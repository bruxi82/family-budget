# FamilyBudget — Enterprise Edition

## დაყენება

```bash
# 1. დამოკიდებულებების დაყენება
pip install -r requirements.txt

# 2. სერვერის გაშვება
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 3. ბრაუზერში გახსნა
# http://localhost:8000
```

## ფუნქციონალი

- ✅ ეტაპი 1: Multi-User (ოჯახის წევრები) + Pie Chart
- ✅ ეტაპი 2: ფილტრები (თარიღი, წევრი) + ბიუჯეტის ლიმიტები
- ✅ ეტაპი 3: Excel + PDF ექსპორტი
- ✅ ეტაპი 4: Google Gemini AI ანალიზი

## AI მრჩეველი

AI ანალიზისთვის საჭიროა Google Gemini API Key:
1. https://aistudio.google.com/apikey
2. AI მრჩეველი ტაბიდან შეიყვანეთ key
3. დააჭირეთ "გაანალიზე ჩემი ბიუჯეტი"

ან დაყენეთ environment variable:
```bash
export GEMINI_API_KEY="your-key-here"
```
