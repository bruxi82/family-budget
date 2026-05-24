from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func, and_
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime, date
import json
import io
import os

from models import (
    engine, SessionLocal, Base, Category, Transaction, FamilyMember,
    create_tables, get_db
)

app = FastAPI(title="FamilyBudget API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# ─── Pydantic Schemas ───────────────────────────────────────────────────────

class CategoryCreate(BaseModel):
    name: str
    type: str
    color: str = "#6366f1"
    monthly_limit: Optional[float] = None

class CategoryResponse(BaseModel):
    id: int
    name: str
    type: str
    color: str
    monthly_limit: Optional[float]
    created_at: datetime

    class Config:
        from_attributes = True

class TransactionCreate(BaseModel):
    amount: float = Field(..., gt=0)
    description: str
    category_id: int
    category_name: str
    type: str
    user_name: str = "მთავარი"
    date: Optional[datetime] = None

class TransactionResponse(BaseModel):
    id: int
    amount: float
    description: str
    category_id: int
    category_name: str
    type: str
    user_name: str
    date: datetime
    created_at: datetime

    class Config:
        from_attributes = True

class FamilyMemberCreate(BaseModel):
    name: str
    emoji: str = "👤"
    color: str = "#6366f1"

class FamilyMemberResponse(BaseModel):
    id: int
    name: str
    emoji: str
    color: str

    class Config:
        from_attributes = True

class CategoryLimitUpdate(BaseModel):
    monthly_limit: Optional[float]

class AIAnalyzeRequest(BaseModel):
    api_key: Optional[str] = None

# ─── Startup ────────────────────────────────────────────────────────────────

@app.on_event("startup")
def startup():
    create_tables()
    db = SessionLocal()
    try:
        # Seed default family members
        if db.query(FamilyMember).count() == 0:
            defaults = [
                FamilyMember(name="მამა", emoji="👨", color="#3b82f6"),
                FamilyMember(name="დედა", emoji="👩", color="#ec4899"),
                FamilyMember(name="შვილი", emoji="🧒", color="#10b981"),
            ]
            db.add_all(defaults)
            db.commit()

        # Seed default categories
        if db.query(Category).count() == 0:
            cats = [
                Category(name="ხელფასი", type="income", color="#10b981"),
                Category(name="ბიზნეს შემოსავალი", type="income", color="#06b6d4"),
                Category(name="საკვები", type="expense", color="#f59e0b", monthly_limit=500.0),
                Category(name="ტრანსპორტი", type="expense", color="#3b82f6", monthly_limit=200.0),
                Category(name="კომუნალური", type="expense", color="#8b5cf6", monthly_limit=300.0),
                Category(name="გართობა", type="expense", color="#ec4899", monthly_limit=150.0),
                Category(name="ჯანდაცვა", type="expense", color="#ef4444", monthly_limit=200.0),
                Category(name="განათლება", type="expense", color="#f97316"),
            ]
            db.add_all(cats)
            db.commit()
    finally:
        db.close()

# ─── Frontend ───────────────────────────────────────────────────────────────

@app.get("/", response_class=HTMLResponse)
def serve_frontend():
    with open("templates/index.html", "r", encoding="utf-8") as f:
        return f.read()

# ─── Categories ─────────────────────────────────────────────────────────────

@app.get("/api/categories", response_model=List[CategoryResponse])
def get_categories(db: Session = Depends(get_db)):
    return db.query(Category).all()

@app.post("/api/categories", response_model=CategoryResponse)
def create_category(cat: CategoryCreate, db: Session = Depends(get_db)):
    existing = db.query(Category).filter(Category.name == cat.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="კატეგორია უკვე არსებობს")
    new_cat = Category(**cat.dict())
    db.add(new_cat)
    try:
        db.commit()
        db.refresh(new_cat)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return new_cat

@app.patch("/api/categories/{cat_id}/limit")
def update_category_limit(cat_id: int, body: CategoryLimitUpdate, db: Session = Depends(get_db)):
    cat = db.query(Category).filter(Category.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="კატეგორია ვერ მოიძებნა")
    cat.monthly_limit = body.monthly_limit
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}

@app.delete("/api/categories/{cat_id}")
def delete_category(cat_id: int, db: Session = Depends(get_db)):
    cat = db.query(Category).filter(Category.id == cat_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="კატეგორია ვერ მოიძებნა")
    db.delete(cat)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}

# ─── Family Members ──────────────────────────────────────────────────────────

@app.get("/api/family-members", response_model=List[FamilyMemberResponse])
def get_family_members(db: Session = Depends(get_db)):
    return db.query(FamilyMember).all()

@app.post("/api/family-members", response_model=FamilyMemberResponse)
def create_family_member(member: FamilyMemberCreate, db: Session = Depends(get_db)):
    existing = db.query(FamilyMember).filter(FamilyMember.name == member.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="ოჯახის წევრი უკვე არსებობს")
    new_member = FamilyMember(**member.dict())
    db.add(new_member)
    try:
        db.commit()
        db.refresh(new_member)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return new_member

@app.delete("/api/family-members/{member_id}")
def delete_family_member(member_id: int, db: Session = Depends(get_db)):
    member = db.query(FamilyMember).filter(FamilyMember.id == member_id).first()
    if not member:
        raise HTTPException(status_code=404, detail="წევრი ვერ მოიძებნა")
    db.delete(member)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}

# ─── Transactions ────────────────────────────────────────────────────────────

@app.get("/api/transactions", response_model=List[TransactionResponse])
def get_transactions(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user_name: Optional[str] = Query(None),
    category_id: Optional[int] = Query(None),
    type: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    q = db.query(Transaction)
    if start_date:
        q = q.filter(Transaction.date >= datetime.fromisoformat(start_date))
    if end_date:
        q = q.filter(Transaction.date <= datetime.fromisoformat(end_date + "T23:59:59"))
    if user_name:
        q = q.filter(Transaction.user_name == user_name)
    if category_id:
        q = q.filter(Transaction.category_id == category_id)
    if type:
        q = q.filter(Transaction.type == type)
    return q.order_by(Transaction.date.desc()).all()

@app.post("/api/transactions", response_model=TransactionResponse)
def create_transaction(tx: TransactionCreate, db: Session = Depends(get_db)):
    data = tx.dict()
    if not data.get("date"):
        data["date"] = datetime.utcnow()
    new_tx = Transaction(**data)
    db.add(new_tx)
    try:
        db.commit()
        db.refresh(new_tx)
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return new_tx

@app.delete("/api/transactions/{tx_id}")
def delete_transaction(tx_id: int, db: Session = Depends(get_db)):
    tx = db.query(Transaction).filter(Transaction.id == tx_id).first()
    if not tx:
        raise HTTPException(status_code=404, detail="ტრანზაქცია ვერ მოიძებნა")
    db.delete(tx)
    try:
        db.commit()
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}

# ─── Analytics ───────────────────────────────────────────────────────────────

@app.get("/api/analytics/summary")
def get_summary(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    q = db.query(Transaction)
    if start_date:
        q = q.filter(Transaction.date >= datetime.fromisoformat(start_date))
    if end_date:
        q = q.filter(Transaction.date <= datetime.fromisoformat(end_date + "T23:59:59"))

    txs = q.all()
    total_income = sum(t.amount for t in txs if t.type == "income")
    total_expense = sum(t.amount for t in txs if t.type == "expense")

    # By category
    by_category = {}
    for t in txs:
        key = t.category_name
        if key not in by_category:
            by_category[key] = {"income": 0, "expense": 0, "type": t.type}
        by_category[key][t.type] += t.amount

    # By user
    by_user = {}
    for t in txs:
        key = t.user_name
        if key not in by_user:
            by_user[key] = {"income": 0, "expense": 0}
        by_user[key][t.type] += t.amount

    # Budget limits check
    now = datetime.utcnow()
    month_start = now.replace(day=1, hour=0, minute=0, second=0)
    categories = db.query(Category).all()
    budget_status = []
    for cat in categories:
        if cat.monthly_limit and cat.type == "expense":
            month_expenses = db.query(func.sum(Transaction.amount)).filter(
                Transaction.category_name == cat.name,
                Transaction.type == "expense",
                Transaction.date >= month_start
            ).scalar() or 0
            pct = (month_expenses / cat.monthly_limit) * 100
            budget_status.append({
                "category": cat.name,
                "limit": cat.monthly_limit,
                "spent": month_expenses,
                "percent": round(pct, 1),
                "color": cat.color
            })

    return {
        "total_income": total_income,
        "total_expense": total_expense,
        "balance": total_income - total_expense,
        "by_category": by_category,
        "by_user": by_user,
        "budget_status": budget_status
    }

# ─── Export Excel ─────────────────────────────────────────────────────────────

@app.get("/api/export/excel")
def export_excel(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    user_name: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
        from openpyxl.utils import get_column_letter

        q = db.query(Transaction)
        if start_date:
            q = q.filter(Transaction.date >= datetime.fromisoformat(start_date))
        if end_date:
            q = q.filter(Transaction.date <= datetime.fromisoformat(end_date + "T23:59:59"))
        if user_name:
            q = q.filter(Transaction.user_name == user_name)
        txs = q.order_by(Transaction.date.desc()).all()

        wb = Workbook()
        ws = wb.active
        ws.title = "ტრანზაქციები"

        # Header style
        header_fill = PatternFill("solid", fgColor="1e293b")
        header_font = Font(bold=True, color="FFFFFF", size=11)
        thin_border = Border(
            left=Side(style='thin', color='CBD5E1'),
            right=Side(style='thin', color='CBD5E1'),
            top=Side(style='thin', color='CBD5E1'),
            bottom=Side(style='thin', color='CBD5E1')
        )

        headers = ["#", "თარიღი", "აღწერა", "კატეგორია", "ტიპი", "ვინ", "თანხა (₾)"]
        col_widths = [5, 18, 30, 20, 12, 15, 15]

        for i, (h, w) in enumerate(zip(headers, col_widths), 1):
            cell = ws.cell(row=1, column=i, value=h)
            cell.font = header_font
            cell.fill = header_fill
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = thin_border
            ws.column_dimensions[get_column_letter(i)].width = w

        ws.row_dimensions[1].height = 25

        # Data rows
        income_fill = PatternFill("solid", fgColor="DCFCE7")
        expense_fill = PatternFill("solid", fgColor="FEE2E2")

        total_income = 0
        total_expense = 0

        for row_idx, tx in enumerate(txs, 2):
            fill = income_fill if tx.type == "income" else expense_fill
            sign = "+" if tx.type == "income" else "-"
            row_data = [
                row_idx - 1,
                tx.date.strftime("%Y-%m-%d %H:%M"),
                tx.description,
                tx.category_name,
                "შემოსავალი" if tx.type == "income" else "ხარჯი",
                tx.user_name,
                f"{sign}{tx.amount:.2f}"
            ]
            for col_idx, val in enumerate(row_data, 1):
                cell = ws.cell(row=row_idx, column=col_idx, value=val)
                cell.fill = fill
                cell.border = thin_border
                cell.alignment = Alignment(horizontal="center" if col_idx != 3 else "left", vertical="center")
            ws.row_dimensions[row_idx].height = 20

            if tx.type == "income":
                total_income += tx.amount
            else:
                total_expense += tx.amount

        # Summary rows
        sum_row = len(txs) + 3
        summary_fill = PatternFill("solid", fgColor="1e293b")
        summary_font = Font(bold=True, color="FFFFFF", size=11)

        summary_data = [
            ("სულ შემოსავალი:", f"+{total_income:.2f} ₾", "10b981"),
            ("სულ ხარჯი:", f"-{total_expense:.2f} ₾", "ef4444"),
            ("ბალანსი:", f"{total_income - total_expense:.2f} ₾", "6366f1"),
        ]

        for i, (label, value, color) in enumerate(summary_data):
            ws.cell(row=sum_row + i, column=5, value=label).font = Font(bold=True, size=11)
            val_cell = ws.cell(row=sum_row + i, column=6, value=value)
            val_cell.font = Font(bold=True, size=12, color=color)

        # Second sheet: summary by category
        ws2 = wb.create_sheet("კატეგორიების შეჯამება")
        ws2.cell(1, 1, "კატეგორია").font = header_font
        ws2.cell(1, 1).fill = header_fill
        ws2.cell(1, 2, "ტიპი").font = header_font
        ws2.cell(1, 2).fill = header_fill
        ws2.cell(1, 3, "ჯამი (₾)").font = header_font
        ws2.cell(1, 3).fill = header_fill
        ws2.column_dimensions["A"].width = 25
        ws2.column_dimensions["B"].width = 15
        ws2.column_dimensions["C"].width = 15

        cat_totals = {}
        for tx in txs:
            key = (tx.category_name, tx.type)
            cat_totals[key] = cat_totals.get(key, 0) + tx.amount

        for i, ((cat, typ), total) in enumerate(sorted(cat_totals.items()), 2):
            ws2.cell(i, 1, cat)
            ws2.cell(i, 2, "შემოსავალი" if typ == "income" else "ხარჯი")
            ws2.cell(i, 3, f"{total:.2f}")
            fill = income_fill if typ == "income" else expense_fill
            for c in [1, 2, 3]:
                ws2.cell(i, c).fill = fill
                ws2.cell(i, c).border = thin_border

        output = io.BytesIO()
        wb.save(output)
        output.seek(0)

        filename = f"familybudget_{datetime.now().strftime('%Y%m%d_%H%M%S')}.xlsx"
        return StreamingResponse(
            output,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Excel ექსპორტის შეცდომა: {str(e)}")

# ─── Export PDF ───────────────────────────────────────────────────────────────

@app.get("/api/export/pdf")
def export_pdf(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        from reportlab.lib import colors
        from reportlab.lib.units import cm
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable
        from reportlab.lib.enums import TA_CENTER, TA_RIGHT, TA_LEFT
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont

        q = db.query(Transaction)
        if start_date:
            q = q.filter(Transaction.date >= datetime.fromisoformat(start_date))
        if end_date:
            q = q.filter(Transaction.date <= datetime.fromisoformat(end_date + "T23:59:59"))
        txs = q.order_by(Transaction.date.desc()).all()

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer, pagesize=A4,
            rightMargin=2*cm, leftMargin=2*cm,
            topMargin=2*cm, bottomMargin=2*cm
        )

        styles = getSampleStyleSheet()
        navy = colors.HexColor("#1e293b")
        green = colors.HexColor("#10b981")
        red = colors.HexColor("#ef4444")
        purple = colors.HexColor("#6366f1")
        light_gray = colors.HexColor("#f8fafc")
        mid_gray = colors.HexColor("#e2e8f0")

        title_style = ParagraphStyle("title", fontSize=22, fontName="Helvetica-Bold",
                                      textColor=navy, alignment=TA_CENTER, spaceAfter=4)
        sub_style = ParagraphStyle("sub", fontSize=10, fontName="Helvetica",
                                    textColor=colors.HexColor("#64748b"), alignment=TA_CENTER, spaceAfter=16)
        section_style = ParagraphStyle("section", fontSize=13, fontName="Helvetica-Bold",
                                        textColor=navy, spaceBefore=14, spaceAfter=6)

        story = []

        # Title
        story.append(Paragraph("FamilyBudget", title_style))
        period = f"{start_date or 'დასაწყისი'} — {end_date or datetime.now().strftime('%Y-%m-%d')}"
        story.append(Paragraph(f"ფინანსური ანგარიში | {period}", sub_style))
        story.append(HRFlowable(width="100%", thickness=2, color=purple))
        story.append(Spacer(1, 16))

        # Summary cards
        total_income = sum(t.amount for t in txs if t.type == "income")
        total_expense = sum(t.amount for t in txs if t.type == "expense")
        balance = total_income - total_expense

        summary_data = [
            ["სულ შემოსავალი", "სულ ხარჯი", "ბალანსი"],
            [f"+{total_income:,.2f} GEL", f"-{total_expense:,.2f} GEL",
             f"{'+'if balance>=0 else ''}{balance:,.2f} GEL"]
        ]
        summary_table = Table(summary_data, colWidths=[5.5*cm, 5.5*cm, 5.5*cm])
        summary_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), navy),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("BACKGROUND", (0, 1), (0, 1), colors.HexColor("#dcfce7")),
            ("BACKGROUND", (1, 1), (1, 1), colors.HexColor("#fee2e2")),
            ("BACKGROUND", (2, 1), (2, 1), colors.HexColor("#ede9fe") if balance >= 0 else colors.HexColor("#fee2e2")),
            ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
            ("FONTSIZE", (0, 0), (-1, 0), 10),
            ("FONTSIZE", (0, 1), (-1, 1), 14),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("ROWBACKGROUNDS", (0, 0), (-1, -1), [None, None]),
            ("BOX", (0, 0), (-1, -1), 1, mid_gray),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, mid_gray),
            ("TOPPADDING", (0, 0), (-1, -1), 10),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ]))
        story.append(summary_table)
        story.append(Spacer(1, 20))

        # Transactions table
        story.append(Paragraph("ტრანზაქციების სია", section_style))
        story.append(HRFlowable(width="100%", thickness=1, color=mid_gray))
        story.append(Spacer(1, 8))

        tdata = [["თარიღი", "აღწერა", "კატეგორია", "ვინ", "თანხა"]]
        for tx in txs[:100]:
            sign = "+" if tx.type == "income" else "-"
            tdata.append([
                tx.date.strftime("%d.%m.%Y"),
                tx.description[:28],
                tx.category_name,
                tx.user_name,
                f"{sign}{tx.amount:,.2f}"
            ])

        col_w = [3*cm, 5.5*cm, 3.5*cm, 3*cm, 2.5*cm]
        t = Table(tdata, colWidths=col_w, repeatRows=1)
        row_colors = []
        for i, tx in enumerate(txs[:100], 1):
            if tx.type == "income":
                row_colors.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#f0fdf4")))
            else:
                row_colors.append(("BACKGROUND", (0, i), (-1, i), colors.HexColor("#fff5f5")))

        t.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), navy),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("FONTSIZE", (0, 0), (-1, -1), 8),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("ALIGN", (1, 0), (1, -1), "LEFT"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("BOX", (0, 0), (-1, -1), 1, mid_gray),
            ("INNERGRID", (0, 0), (-1, -1), 0.3, mid_gray),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ] + row_colors))
        story.append(t)

        if len(txs) > 100:
            story.append(Spacer(1, 8))
            story.append(Paragraph(f"* ნაჩვენებია პირველი 100 ჩანაწერი {len(txs)}-დან", sub_style))

        # Category summary
        story.append(Spacer(1, 20))
        story.append(Paragraph("კატეგორიების შეჯამება", section_style))
        story.append(HRFlowable(width="100%", thickness=1, color=mid_gray))
        story.append(Spacer(1, 8))

        cat_totals = {}
        for tx in txs:
            key = (tx.category_name, tx.type)
            cat_totals[key] = cat_totals.get(key, 0) + tx.amount

        cdata = [["კატეგორია", "ტიპი", "ჯამი (GEL)", "% სულ ხარჯისა"]]
        for (cat, typ), total in sorted(cat_totals.items(), key=lambda x: -x[1]):
            pct = (total / total_expense * 100) if typ == "expense" and total_expense > 0 else "-"
            pct_str = f"{pct:.1f}%" if isinstance(pct, float) else pct
            cdata.append([cat, "შემოსავალი" if typ == "income" else "ხარჯი", f"{total:,.2f}", pct_str])

        ct = Table(cdata, colWidths=[5*cm, 3.5*cm, 4*cm, 4.5*cm])
        ct.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), navy),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
            ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
            ("FONTSIZE", (0, 0), (-1, -1), 9),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("BOX", (0, 0), (-1, -1), 1, mid_gray),
            ("INNERGRID", (0, 0), (-1, -1), 0.3, mid_gray),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [light_gray, colors.white]),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
        ]))
        story.append(ct)

        story.append(Spacer(1, 24))
        story.append(HRFlowable(width="100%", thickness=1, color=mid_gray))
        story.append(Paragraph(
            f"ანგარიში გენერირებულია: {datetime.now().strftime('%d.%m.%Y %H:%M')} | FamilyBudget v2.0",
            sub_style
        ))

        doc.build(story)
        buffer.seek(0)
        filename = f"familybudget_report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
        return StreamingResponse(
            buffer,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF ექსპორტის შეცდომა: {str(e)}")

# ─── AI Analysis ──────────────────────────────────────────────────────────────

@app.post("/api/ai/analyze")
def ai_analyze(body: AIAnalyzeRequest, db: Session = Depends(get_db)):
    try:
        import google.generativeai as genai

        api_key = body.api_key or os.getenv("GEMINI_API_KEY", "")
        if not api_key:
            raise HTTPException(status_code=400, detail="Gemini API გასაღები არ არის მითითებული")

        genai.configure(api_key=api_key)

        # Gather current month stats
        now = datetime.utcnow()
        month_start = now.replace(day=1, hour=0, minute=0, second=0)
        txs = db.query(Transaction).filter(Transaction.date >= month_start).all()

        total_income = sum(t.amount for t in txs if t.type == "income")
        total_expense = sum(t.amount for t in txs if t.type == "expense")

        by_category = {}
        for t in txs:
            if t.type == "expense":
                by_category[t.category_name] = by_category.get(t.category_name, 0) + t.amount

        by_user = {}
        for t in txs:
            if t.user_name not in by_user:
                by_user[t.user_name] = {"income": 0, "expense": 0}
            by_user[t.user_name][t.type] += t.amount

        categories = db.query(Category).all()
        limits = {c.name: c.monthly_limit for c in categories if c.monthly_limit}

        stats = {
            "month": now.strftime("%Y-%m"),
            "total_income": total_income,
            "total_expense": total_expense,
            "balance": total_income - total_expense,
            "savings_rate": round((1 - total_expense/total_income)*100, 1) if total_income > 0 else 0,
            "expenses_by_category": by_category,
            "activity_by_member": by_user,
            "budget_limits": limits,
            "transaction_count": len(txs)
        }

        prompt = f"""
შენ ხარ პროფესიონალი ოჯახის ფინანსური მრჩეველი. გაანალიზე შემდეგი ოჯახის ბიუჯეტის მონაცემები და 
მიეცი დეტალური, პერსონალიზებული რჩევები გამართულ ქართულ ენაზე.

**მიმდინარე თვის ფინანსური სტატისტიკა:**
```json
{json.dumps(stats, ensure_ascii=False, indent=2)}
```

გთხოვ, მომაწოდო ანალიზი შემდეგი სტრუქტურით (Markdown ფორმატში):

## 📊 ბიუჯეტის შეფასება
[ზოგადი შეფასება - კარგია თუ ცუდი, რატომ]

## 🔍 ძირითადი დასკვნები
[3-4 მნიშვნელოვანი დასკვნა მონაცემებიდან]

## ⚠️ სფეროები განსახილველად
[სადაც ყველაზე მეტი გაუმჯობესება შეიძლება]

## 💡 პრაქტიკული რჩევები
[5 კონკრეტული, განხორციელებადი ნაბიჯი]

## 🎯 შემდეგი თვის მიზნები
[3 სპეციფიური, გაზომვადი მიზანი]

## 💰 დაზოგვის სტრატეგია
[კომფლექტური სტრატეგია ამ ოჯახის სიტუაციისთვის]

იყავი კონკრეტული, გამოიყენე ზუსტი ციფრები მონაცემებიდან. ტონი: პროფესიონალური მაგრამ მეგობრული.
"""

        model = genai.GenerativeModel("gemini-1.5-flash")
        response = model.generate_content(prompt)
        return {"analysis": response.text, "stats": stats}

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI ანალიზის შეცდომა: {str(e)}")
