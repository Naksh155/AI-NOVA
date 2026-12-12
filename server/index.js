
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import rateLimit from 'express-rate-limit';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '10mb' }));

app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 20
}));

app.get('/api/status', (req, res) => {
  res.json({ status: 'online' });
});

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: 'Gemini API key is not configured.'
      });
    }

    const ai = new GoogleGenAI({ apiKey });
    const { message } = req.body;

    if (!message || typeof message !== 'string') {
      return res.status(400).json({
        error: 'Please provide a message.'
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: message
    });

    res.json({ reply: response.text });
  } catch (error) {
    console.error('Gemini error:', error);
    res.status(500).json({
      error: 'Something went wrong. Please try again.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`Midnight Tech running on port ${PORT}`);
});
