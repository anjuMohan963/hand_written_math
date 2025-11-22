// server.js
const express = require('express');
const multer = require('multer');
const axios = require('axios');
const cors = require('cors');
const nerdamer = require('nerdamer/all'); // includes algebra features
const fs = require('fs');

const upload = multer();
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('../frontend')); // serve frontend if you want

// Read Mathpix credentials from env
const MATHPIX_APP_ID = process.env.MATHPIX_APP_ID;
const MATHPIX_APP_KEY = process.env.MATHPIX_APP_KEY;
if (!MATHPIX_APP_ID || !MATHPIX_APP_KEY) {
  console.warn("Set MATHPIX_APP_ID and MATHPIX_APP_KEY in environment");
}

// helper: call Mathpix
async function callMathpix(imageBuffer) {
  const payload = {
    src: `data:image/jpeg;base64,${imageBuffer.toString('base64')}`,
    formats: ["latex_simplified","latex"],
    ocr: ["math"]
  };
  const headers = {
    "app_id": MATHPIX_APP_ID,
    "app_key": MATHPIX_APP_KEY,
    "Content-type": "application/json"
  };
  const resp = await axios.post("https://api.mathpix.com/v3/text", payload, { headers, timeout: 30000 });
  return resp.data;
}

// Simple sanitizer: convert common LaTeX to a nicer infix for nerdamer
function latexToInfix(latex) {
  if (!latex) return '';
  let s = latex;

  // basic replacements (extend as needed)
  s = s.replace(/\\frac\s*\{([^}])\}\s\{([^}]*)\}/g, '($1)/($2)');
  s = s.replace(/\\sqrt\{([^}]*)\}/g, 'sqrt($1)');
  s = s.replace(/\\left/g, '');
  s = s.replace(/\\right/g, '');
  s = s.replace(/\\cdot/g, '*');
  s = s.replace(/\\times/g, '*');
  s = s.replace(/\\,/g, '');
  s = s.replace(/\\ /g, '');
  s = s.replace(/\^ \{([^}]*)\}/g, '^($1)');
  // ^{..}
  s = s.replace(/\^\{([^}]*)\}/g, '^($1)');
  // simple ^x
  s = s.replace(/\^([a-zA-Z0-9])/g, '^($1)');
  // remove $ signs
  s = s.replace(/\$/g,'');
  // Replace LaTeX symbols for = (rare)
  s = s.replace(/\s*=\s*/g, ' = ');
  // convert common greek letters to names if needed
  s = s.replace(/\\alpha/g, 'alpha');
  s = s.replace(/\\beta/g, 'beta');
  // remove braces leftover
  s = s.replace(/[{}]/g, '');
  // trim
  s = s.trim();
  return s;
}

app.post('/upload-image', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ success:false, error:'no file' });
    const mp = await callMathpix(file.buffer);
    // pick latex_simplified if available else latex
    const latex = mp.latex_simplified || mp.latex || '';
    return res.json({ success:true, latex, mathpix: mp });
  } catch (err) {
    console.error(err?.response?.data || err.message || err);
    return res.status(500).json({ success:false, error: (err.response?.data || err.message || 'unknown') });
  }
});

app.post('/parse-solve', express.urlencoded({ extended: true }), async (req, res) => {
  try {
    const latex = req.body.latex || '';
    const solveFor = req.body.solveFor || null; // optional
    const infix = latexToInfix(latex);

    // attempt to solve:
    // If contains '=', treat as equation
    let solutions = null;
    if (infix.includes('=')) {
      // split at '=' for single equation
      const parts = infix.split('=');
      if (parts.length === 2) {
        const lhs = parts[0];
        const rhs = parts[1];
        const eq = '${lhs} - (${rhs})'; // transform eq to expression = 0
        try {
          // decide variable
          let variable = solveFor;
          if (!variable) {
            // try detect variable by regex of letters
            const vars = Array.from(new Set((eq.match(/[a-zA-Z]+/g)||[])));
            variable = vars.length ? vars[0] : null;
          }
          if (!variable) {
            // fallback: try solving symbolically (nerdamer may require variable)
            const sol = nerdamer.solveEquations(eq);
            solutions = sol;
          } else {
            // nerdamer: solve(expression, variable)
            const sol = nerdamer.solve(eq, variable);
            solutions = sol.toString();
          }
        } catch (e) {
          solutions = { error: 'nerdamer solve failed', detail: e.message || String(e) };
        }
      } else {
        solutions = { error: 'multiple = signs not supported in this simple demo' };
      }
    } else {
      // not an equation: try simplify / evaluate
      try {
        const out = nerdamer(infix).toString();
        solutions = { value: out };
      } catch (e) {
        solutions = { error: 'parse/simplify failed', detail: e.message || String(e) };
      }
    }

    return res.json({ success:true, latex, infix, solutions });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success:false, error: err.message || String(err) });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, ()=> console.log('Server running on port ${PORT}'));