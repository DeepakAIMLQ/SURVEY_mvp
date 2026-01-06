from sqlalchemy import Column, Integer, String, Text,DateTime
from database import Base
import datetime
import uuid

class Survey(Base):
    __tablename__ = "surveys"
    id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    title = Column(String)
    schema_json = Column(String)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

class SurveyResponse(Base):
    __tablename__ = "responses"
    id = Column(Integer, primary_key=True, index=True)
    survey_id = Column(String) # Link to the Survey ID
    survey_title = Column(String)
    answers_json = Column(String)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)