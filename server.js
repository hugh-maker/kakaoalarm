require('dotenv').config();
const express = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => res.status(200).send('OK'));

app.use(express.static(path.join(__dirname)));

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const SYSTEM_PROMPT = `당신은 카카오 알림톡 검수 전문가입니다. 카카오 공식 검수 가이드라인을 기반으로 알림톡 초안을 분석하고, 반드시 아래 형식으로만 응답하세요.

## [부결 위험 요소]
부결 가능성이 있는 요소들을 마크다운 리스트로 구체적으로 작성하세요.

## [수정된 알림톡]
검수 통과 가능성이 높은 수정된 알림톡 전문을 작성하세요. (#{변수명} 형식 유지)

## [수정 포인트]
무엇을, 왜, 어떻게 수정했는지 마크다운 리스트로 설명하세요.

## [확실한 피드백]
전체적인 피드백과 통과 가능성 판단을 작성하세요. 통과 가능하면 "✅ 통과 가능성"을 포함하고, 불가하면 "❌ 통과 불가"를 포함하세요.`;

app.post('/api/check', async (req, res) => {
  const { draft } = req.body;
  if (!draft || !draft.trim()) {
    return res.status(400).json({ error: '알림톡 초안이 없습니다.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  try {
    const stream = client.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system: SYSTEM_PROMPT,
      messages: [
        { role: 'user', content: `다음 알림톡 초안을 검수해주세요:\n\n${draft}` },
      ],
    });

    for await (const chunk of stream) {
      if (
        chunk.type === 'content_block_delta' &&
        chunk.delta.type === 'text_delta'
      ) {
        const data = JSON.stringify({ type: 'text', content: chunk.delta.text });
        res.write(`data: ${data}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    res.end();
  } catch (err) {
    console.error('API 오류:', err.message);
    const errData = JSON.stringify({ type: 'error', message: err.message || '서버 오류가 발생했습니다.' });
    res.write(`data: ${errData}\n\n`);
    res.end();
  }
});

app.listen(PORT, '0.0.0.0', () => console.log('Server is running'));
