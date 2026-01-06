import React, { useState, useEffect } from 'react';
import Form from '@rjsf/core';
import validator from '@rjsf/validator-ajv8';
import Dashboard from './Dashboard';

const SurveyBuilder = () => {
  const [prompt, setPrompt] = useState("");
  const [schema, setSchema] = useState(null);
  const [surveyId, setSurveyId] = useState(null);
  const [uiSchema, setUiSchema] = useState({});
  const [loading, setLoading] = useState(false);
  const [view, setView] = useState("builder");
  const [shareUrl, setShareUrl] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    if (id) fetchSurveyById(id);
  }, []);

  const fetchSurveyById = async (id) => {
    setLoading(true);
    try {
      const res = await fetch(`http://localhost:8000/survey/${id}`);
      const data = await res.json();
      setSurveyId(id);
      setupForm(data.schema);
    } catch (e) { alert("Survey not found."); } 
    finally { setLoading(false); }
  };

  const setupForm = (generatedSchema) => {
    const newUiSchema = {
      "ui:submitButtonOptions": {
        "props": { "className": "btn btn-success w-100 mt-4 fw-bold" },
        "submitText": "Submit Responses"
      }
    };
    Object.keys(generatedSchema.properties || {}).forEach(key => {
      if (generatedSchema.properties[key].enum) newUiSchema[key] = { "ui:widget": "radio" };
      if (generatedSchema.properties[key].type === "integer") newUiSchema[key] = { "ui:widget": "range" };
    });
    setSchema(generatedSchema);
    setUiSchema(newUiSchema);
  };

  const generateForm = async () => {
    if (!prompt) return;
    setLoading(true);
    try {
      const res = await fetch("http://localhost:8000/generate-survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      const parsedSchema = JSON.parse(data.schema.replace(/```json|```/g, "").trim());
      setSurveyId(data.id);
      setShareUrl(`${window.location.origin}${window.location.pathname}?id=${data.id}`);
      setupForm(parsedSchema);
    } catch (e) { alert("Generation failed."); } 
    finally { setLoading(false); }
  };

  const handleFormSubmit = async ({ formData }) => {
    await fetch("http://localhost:8000/submit-survey", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ survey_id: surveyId, title: schema.title, answers: formData }),
    });
    alert("Response Saved!");
  };

  const isSharedLink = new URLSearchParams(window.location.search).has("id");

  return (
    <div style={{ backgroundColor: '#f4f7f9', minHeight: '100vh', padding: '40px 0' }}>
      <div className="container">
        {!isSharedLink && (
          <div className="text-center mb-5">
            <div className="btn-group bg-white shadow-sm p-1" style={{ borderRadius: '30px' }}>
              <button className={`btn px-4 ${view==='builder'?'btn-primary':'btn-light'}`} style={{ borderRadius: '25px' }} onClick={()=>setView("builder")}>🛠️ Builder</button>
              <button className={`btn px-4 ${view==='dashboard'?'btn-primary':'btn-light'}`} style={{ borderRadius: '25px' }} onClick={()=>setView("dashboard")}>📊 Results</button>
            </div>
          </div>
        )}

        {view === "builder" ? (
          <div className="row justify-content-center">
            <div className="col-md-7">
              <div className="card shadow-sm border-0 p-4" style={{ borderRadius: '15px' }}>
                {!isSharedLink && (
                  <>
                    <h4 className="fw-bold mb-3">AI Survey Generator</h4>
                    <div className="input-group mb-3">
                      <input className="form-control" value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder="Describe your survey..." />
                      <button className="btn btn-dark" onClick={generateForm} disabled={loading}>{loading ? "..." : "Generate"}</button>
                    </div>
                  </>
                )}
                
                {shareUrl && (
                  <div className="alert alert-info d-flex justify-content-between align-items-center">
                    <small className="text-truncate"><strong>Link:</strong> {shareUrl}</small>
                    <button className="btn btn-sm btn-primary ms-2" onClick={() => {navigator.clipboard.writeText(shareUrl); alert("Copied!")}}>Copy</button>
                  </div>
                )}

                {schema && (
                  <div className="p-4 bg-white border-top mt-3">
                    <h3 className="text-center text-primary mb-4">{schema.title}</h3>
                    <Form schema={schema} uiSchema={uiSchema} validator={validator} onSubmit={handleFormSubmit} />
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : <Dashboard />}
      </div>
    </div>
  );
};

export default SurveyBuilder;