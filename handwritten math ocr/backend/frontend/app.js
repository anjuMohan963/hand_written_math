const BACKEND = "http://127.0.0.1:5000";

document.getElementById('upload').onclick = async () => {
  const f = document.getElementById('file').files[0];
  if (!f) return alert("Choose an image");
  document.getElementById('status').innerText = "Uploading...";
  const form = new FormData();
  form.append("file", f);
  try {
    const resp = await fetch(BACKEND + "/upload-image", { method: "POST", body: form });
    const data = await resp.json();
    if (!data.success) {
      document.getElementById('status').innerText = "OCR failed: " + JSON.stringify(data.error);
      return;
    }
    document.getElementById('status').innerText = "OCR OK";
    const latex = data.latex || "";
    document.getElementById('latex').value = latex;
    renderLatex(latex);
  }catch (e) {
    document.getElementById('status').innerText = "Error: " + e.message;
  }
};

document.getElementById('render').onclick = () => {
  renderLatex(document.getElementById('latex').value);
};

document.getElementById('solve').onclick = async () => {
  const latex = document.getElementById('latex').value;
  const body = new URLSearchParams();
  body.append("latex", latex);
  // optionally: body.append("solveFor", "x")
  document.getElementById('result').innerText = "Solving...";
  try {
    const resp = await fetch(BACKEND + "/parse-solve", { method: "POST", body });
    const data = await resp.json();
    document.getElementById('result').innerText = JSON.stringify(data, null, 2);
  } catch (e) {
    document.getElementById('result').innerText = "Error: " + e.message;
  }
};

function renderLatex(latex) {
  const out = document.getElementById('rendered');
  if (!latex || latex.trim() === "") { out.innerText = "(no LaTeX)"; return; }
  try {
    katex.render(latex, out, { throwOnError:false, displayMode:true });
  } catch(e) {
    out.innerText = "Render error: " + e.message;
  }
}