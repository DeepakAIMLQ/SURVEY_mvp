import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const Dashboard = () => {
  const [responses, setResponses] = useState([]);
  const [analysis, setAnalysis] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => { fetchResponses(); }, []);

  const fetchResponses = async () => {
    try {
      const res = await fetch("http://localhost:8000/responses");
      const data = await res.json();
      setResponses(data);
    } catch (error) { console.error(error); } 
    finally { setLoading(false); }
  };

  const exportCSV = (surveyTitle) => {
    const filtered = responses.filter(r => r.title === surveyTitle);
    if (filtered.length === 0) return;
    const csvData = filtered.map(r => ({ ID: r.id, Date: r.date, ...r.data }));
    const headers = Object.keys(csvData[0]);
    const csvContent = [
      headers.join(","),
      ...csvData.map(row => headers.map(h => `"${String(row[h] || '').replace(/"/g, '""')}"`).join(","))
    ].join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${surveyTitle.replace(/\s+/g, '_')}_Results.csv`;
    a.click();
  };

  const getAIAnalysis = async () => {
    if (responses.length === 0) return;
    setAnalyzing(true);
    try {
      const res = await fetch(`http://localhost:8000/analyze-results/${responses[0].title}`);
      const data = await res.json();
      setAnalysis(data.analysis);
    } catch (e) { alert("AI Analysis failed."); } 
    finally { setAnalyzing(false); }
  };

  const chartData = responses.reduce((acc, curr) => {
    const rating = curr.data.satisfaction || curr.data.rating || "N/A";
    const key = `Rating ${rating}`;
    const existing = acc.find(item => item.name === key);
    if (existing) existing.count += 1;
    else acc.push({ name: key, count: 1 });
    return acc;
  }, []);

  const uniqueTitles = [...new Set(responses.map(r => r.title))];

  if (loading) return <div className="text-center mt-5"><div className="spinner-border"></div></div>;

  return (
    <div className="container pb-5">
      <div className="card shadow-sm border-0 mb-4 p-3" style={{ borderRadius: '15px' }}>
        <h5 className="fw-bold mb-3">Download Reports by Survey</h5>
        <div className="d-flex flex-wrap gap-2">
          {uniqueTitles.map(title => (
            <button key={title} className="btn btn-outline-primary btn-sm" onClick={() => exportCSV(title)}>
              📥 Export CSV: {title}
            </button>
          ))}
        </div>
      </div>

      <div className="row mb-4">
        <div className="col-lg-7">
          <div className="card shadow-sm border-0 bg-dark text-white h-100 p-3" style={{ borderRadius: '15px' }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">✨ AI Analysis</h5>
              <button className="btn btn-primary btn-sm" onClick={getAIAnalysis} disabled={analyzing}>
                {analyzing ? "Analyzing..." : "Analyze Latest"}
              </button>
            </div>
            <div className="p-3 bg-secondary bg-opacity-25 rounded overflow-auto" style={{ maxHeight: '200px' }}>
              {analysis || "No analysis yet."}
            </div>
          </div>
        </div>
        <div className="col-lg-5">
          <div className="card shadow-sm border-0 h-100 p-3" style={{ borderRadius: '15px' }}>
            <h5 className="fw-bold mb-4">Response Trends</h5>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="name"/><YAxis/><Tooltip/><Bar dataKey="count" fill="#0d6efd"/></BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="card shadow-sm border-0 p-3" style={{ borderRadius: '15px' }}>
        <h5 className="fw-bold mb-3">Raw Responses</h5>
        <div className="table-responsive">
          <table className="table table-hover align-middle small">
            <thead className="table-light"><tr><th>ID</th><th>Survey</th><th>Data</th><th>Date</th></tr></thead>
            <tbody>
              {responses.map(res => (
                <tr key={res.id}><td>{res.id}</td><td className="fw-bold">{res.title}</td><td>{JSON.stringify(res.data)}</td><td>{res.date.split(' ')[0]}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;