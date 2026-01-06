from fastapi import FastAPI, Depends, File, UploadFile
from pydantic import BaseModel
from crewai import Agent, Task, Crew, LLM
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import json
import datetime
import os
import io
import uuid
import models
from database import engine, get_db
from dotenv import load_dotenv
from fastapi.responses import StreamingResponse
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image
from reportlab.lib.utils import ImageReader

load_dotenv()

# Create the DB tables on startup
models.Base.metadata.create_all(bind=engine)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)
LOGO_PATH = os.path.join(UPLOAD_DIR, "user_logo.png")

local_llm = LLM(
    model="ollama/llama3.2",
    base_url="http://localhost:11434",
    temperature=0.7
)

survey_designer = Agent(
    role="Survey Architect",
    goal="Create diverse and engaging JSON schemas.",
    backstory="Expert in form design using JSON Schema standards.",
    verbose=True
)

survey_reviewer = Agent(
    role="Quality Assurance",
    goal="Ensure JSON is valid and keys have no spaces.",
    backstory="A logic expert focused on data integrity.",
    verbose=True
)

data_analyst = Agent(
    role="Data Insights Expert",
    goal="Analyze survey responses and provide summary of trends.",
    backstory="You are a data scientist summarizing raw JSON responses.",
    llm=local_llm,
    verbose=True
)

class PromptRequest(BaseModel):
    prompt: str

class Submission(BaseModel):
    survey_id: str
    title: str
    answers: dict

@app.post("/generate-survey")
async def generate_survey(request: PromptRequest, db: Session = Depends(get_db)):
    task1 = Task(
        description=f"Design a survey for: {request.prompt}. Include title, 5 questions (text, enum, integer).",
        expected_output="A draft JSON Schema.",
        agent=survey_designer
    )
    task2 = Task(
        description="Clean the JSON. OUTPUT ONLY RAW JSON. No markdown.",
        expected_output="Finalized JSON Schema.",
        agent=survey_reviewer,
        context=[task1]
    )
    crew = Crew(agents=[survey_designer, survey_reviewer], tasks=[task1, task2])
    result = str(crew.kickoff())

    clean_json = result.replace("```json", "").replace("```", "").strip()
    schema_data = json.loads(clean_json)
    
    survey_id = str(uuid.uuid4())
    new_survey = models.Survey(
        id=survey_id,
        title=schema_data.get("title", "Untitled Survey"),
        schema_json=clean_json
    )
    db.add(new_survey)
    db.commit()
    
    return {"id": survey_id, "schema": clean_json}

@app.post("/submit-survey")
async def submit_survey(sub: Submission, db: Session = Depends(get_db)):
    db_response = models.SurveyResponse(
        survey_id=sub.survey_id,
        survey_title=sub.title,
        answers_json=json.dumps(sub.answers)
    )
    db.add(db_response)
    db.commit()
    return {"status": "saved"}

@app.get("/responses")
async def get_responses(db: Session = Depends(get_db)):
    rows = db.query(models.SurveyResponse).all()
    return [
        {
            "id": r.id, 
            "survey_id": r.survey_id, 
            "title": r.survey_title, 
            "data": json.loads(r.answers_json), 
            "date": str(r.created_at)
        } for r in rows
    ]

@app.get("/survey/{survey_id}")
async def get_survey(survey_id: str, db: Session = Depends(get_db)):
    survey = db.query(models.Survey).filter(models.Survey.id == survey_id).first()
    if not survey:
        return {"error": "Not found"}
    return {"title": survey.title, "schema": json.loads(survey.schema_json)}

@app.get("/analyze-results/{survey_title}")
async def analyze_results(survey_title: str, db: Session = Depends(get_db)):
    results = db.query(models.SurveyResponse).filter(models.SurveyResponse.survey_title == survey_title).all()
    if not results:
        return {"analysis": "No data available."}

    combined_data = [json.loads(r.answers_json) for r in results]
    analysis_task = Task(
        description=f"Analyze these results for '{survey_title}': {json.dumps(combined_data)}.",
        expected_output="Professional executive summary.",
        agent=data_analyst
    )
    crew = Crew(agents=[data_analyst], tasks=[analysis_task])
    report = crew.kickoff()
    return {"analysis": str(report)}

@app.post("/upload-logo")
async def upload_logo(file: UploadFile = File(...)):
    with open(LOGO_PATH, "wb") as buffer:
        buffer.write(await file.read())
    return {"message": "Logo uploaded"}

@app.post("/download-pdf-report")
async def download_pdf_report(request: dict):
    title = request.get("title", "Survey Report")
    analysis_text = request.get("analysis", "No analysis provided.")
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=letter)
    styles = getSampleStyleSheet()
    elements = []

    if os.path.exists(LOGO_PATH):
        elements.append(Image(LOGO_PATH, width=100, height=50))
        elements.append(Spacer(1, 12))

    elements.append(Paragraph(f"Analysis Report: {title}", styles['Title']))
    elements.append(Spacer(1, 24))
    for line in analysis_text.split('\n'):
        if line.strip():
            elements.append(Paragraph(line, styles['Normal']))
            elements.append(Spacer(1, 8))

    doc.build(elements)
    buffer.seek(0)
    return StreamingResponse(buffer, media_type="application/pdf")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)