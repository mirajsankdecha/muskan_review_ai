import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, getCookie, setCookie } from "@tanstack/react-start/server";

const OPENINGS = [
  "I had a very good visit at Muskan General Hospital in Fathwadi and the staff was very kind.",
  "The doctors at Muskan General Hospital near Juhapura are very helpful and explain everything in simple words.",
  "Muskan General Hospital is the Best Hospital in Ahmedabad for caring and clean treatment.",
  "My family had a nice and easy visit at Muskan General Hospital in Ahmedabad.",
  "I found the Best Doctor in Ahmedabad at Muskan General Hospital and they take good care of every patient.",
  "The rooms at Muskan General Hospital are very clean and the staff is polite and fast.",
  "I am happy with my visit to Muskan General Hospital because everything was smooth and on time.",
  "Visiting Muskan General Hospital near Juhapura was easy and the team made me feel very comfortable.",
];

const CLOSINGS = [
  "The treatment was fast and the team helped us at every step.",
  "I felt safe and well cared for during my visit here.",
  "The hospital is neat and clean and the wait time was very short.",
  "The doctor answered all my questions with a smile.",
  "I will surely tell my friends and family in Juhapura and Fathwadi to visit this hospital.",
  "Everything from checkup to recovery was simple and quick.",
  "Truly a good and trusted hospital for families in Ahmedabad.",
  "Thank you to the doctors and kind staff at Muskan General Hospital for their great help.",
];

const globalUsedReviews = new Set<string>();

function normalizeReview(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function pickFallback(excludeList: string[] = [], doctors: string[] = []): string {
  const excludeNorms = new Set(excludeList.map(normalizeReview));
  const docName = doctors.filter(Boolean)[0];

  for (let attempt = 0; attempt < 50; attempt++) {
    const o = OPENINGS[Math.floor(Math.random() * OPENINGS.length)];
    const c = docName
      ? `${docName} at Muskan General Hospital was very kind and explained everything clearly.`
      : CLOSINGS[Math.floor(Math.random() * CLOSINGS.length)];
    const combo = `${o} ${c}`;
    const norm = normalizeReview(combo);

    if (!globalUsedReviews.has(norm) && !excludeNorms.has(norm)) {
      globalUsedReviews.add(norm);
      if (globalUsedReviews.size > 1000) {
        const firstKey = globalUsedReviews.values().next().value;
        if (firstKey) globalUsedReviews.delete(firstKey);
      }
      return combo;
    }
  }

  const randomSuffix = Math.floor(Math.random() * 100);
  const o = OPENINGS[randomSuffix % OPENINGS.length];
  const c = CLOSINGS[(randomSuffix + 3) % CLOSINGS.length];
  return `${o} ${c}`;
}

export function sanitize(text: string): string {
  if (!text) return "";

  // 1. If AI returns multiple options/paragraphs, take only the FIRST non-empty paragraph
  const firstChunk = text
    .split(/\n\s*\n|\n(?=[0-9]+\.|\*|-|Option)/i)[0]
    .replace(/^(Option|Review|\d+\.)[:\s-]*/i, "")
    .trim();

  // 2. Clean markdown, emojis, HTML, control chars
  let t = firstChunk
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[*_`#>~[\]()]/g, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/^\s*[-•\d+.]+\s*/gm, "")
    .replace(/[-–—]/g, " ")
    .replace(/[^a-zA-Z0-9 .]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\.{2,}/g, ".")
    .replace(/!+/g, ".")
    .replace(/\s+/g, " ")
    .trim();

  // 3. Remove leading/trailing quotes
  t = t.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "").trim();

  // 4. Protect honorifics like "Dr." and "Mr." so sentence splitting doesn't break on "Dr."
  t = t
    .replace(/\bDr\./gi, "Dr___")
    .replace(/\bMr\./gi, "Mr___")
    .replace(/\bMrs\./gi, "Mrs___");

  // 5. Extract first 2 complete sentences
  const parts = t.match(/[^.!?]+[.!?]+/g) || [t];
  let out = parts.slice(0, 2).join(" ").trim();

  // Restore protected honorifics
  out = out
    .replace(/Dr___/g, "Dr.")
    .replace(/Mr___/g, "Mr.")
    .replace(/Mrs___/g, "Mrs.");

  if (!/[.!?]$/.test(out)) out += ".";

  // 6. Word count cap (under 40 words) for natural mobile Google Maps reviews
  const words = out.split(/\s+/);
  if (words.length > 40) {
    out =
      words
        .slice(0, 40)
        .join(" ")
        .replace(/[,;:]?$/, "") + ".";
  }

  return out;
}

const buckets = new Map<string, { count: number; resetAt: number }>();
function checkRate(key: string): { ok: boolean; remaining: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + 60 * 60 * 1000 });
    return { ok: true, remaining: 9 };
  }
  if (b.count >= 10) return { ok: false, remaining: 0 };
  b.count += 1;
  return { ok: true, remaining: 10 - b.count };
}

export const generateReview = createServerFn({ method: "POST" })
  .validator(
    (
      input:
        | {
            chips?: string[];
            services?: string[];
            doctors?: string[];
            custom?: string;
            usedReviews?: string[];
          }
        | undefined,
    ) => input ?? {},
  )
  .handler(async ({ data }) => {
    let sid = getCookie("muskan_sid");
    if (!sid) {
      sid = crypto.randomUUID();
      setCookie("muskan_sid", sid, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24,
      });
    }
    const rateKey = `${sid}:${getRequestIP({ xForwardedFor: true }) ?? "ip"}`;
    const rate = checkRate(rateKey);

    const chips = (data.chips ?? []).filter(Boolean).slice(0, 6);
    const services = (data.services ?? []).filter(Boolean).slice(0, 4);
    const doctors = (data.doctors ?? []).filter(Boolean).slice(0, 5);
    const custom = (data.custom ?? "").slice(0, 240).trim();
    const usedReviews = data.usedReviews ?? [];

    if (!rate.ok) {
      return {
        review: pickFallback(usedReviews, doctors),
        fallback: true,
        rateLimited: true,
        remaining: 0,
      };
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return {
        review: pickFallback(usedReviews, doctors),
        fallback: true,
        rateLimited: false,
        remaining: rate.remaining,
      };
    }

    const highlights = chips.join("; ");
    const serviceList = services.join(", ");
    const doctorList = doctors.join(", ");

    const system =
      "You write single authentic 5 star Google Maps reviews for Muskan General Hospital in Fathwadi near Juhapura Ahmedabad. Write like a real patient using very basic easy Grade 4 English words such as good clean kind fast nice helpful and happy. Never use big or hard words. Naturally include Best Hospital in Ahmedabad or Best Doctor in Ahmedabad. Use ONLY alphabets numbers spaces and full stops. Never use dashes hyphens commas or special characters. Output ONLY 2 short simple sentences under 35 words total.";

    const angles = [
      "mentioning how smooth the appointment and checkup felt",
      "highlighting the doctor's clear and patient explanation",
      "focusing on the clean, calm hospital environment and helpful staff",
      "noting how quick and caring the treatment was",
      "sharing how comfortable the nurses and team made you feel",
    ];
    const angle = angles[Math.floor(Math.random() * angles.length)];

    for (let attempt = 0; attempt < 2; attempt++) {
      const nonce = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const userPrompt = `Write ONE unique two sentence 5 star Google review for Muskan General Hospital${
        doctorList ? ` and ${doctorList}` : ""
      } using the easiest words ${angle}.${
        doctorList
          ? ` You MUST mention ${doctorList} by name in the review.`
          : " Do NOT mention any doctor's name."
      }${
        serviceList ? ` Department visited: ${serviceList}.` : ""
      }${highlights ? ` Highlights: ${highlights}.` : ""}${
        custom ? ` Patient note: ${custom}.` : ""
      } Nonce: ${nonce}. Return ONLY the single review text. Do not provide options or lists.`;

      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
            "HTTP-Referer": "https://muskangeneralhospital.com",
            "X-Title": "Muskan General Hospital Review Generator",
          },
          body: JSON.stringify({
            model: "google/gemini-2.0-flash-001",
            messages: [
              { role: "system", content: system },
              { role: "user", content: userPrompt },
            ],
            temperature: 1.0,
            max_tokens: 120,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) {
          console.error("Groq API error:", res.status);
          break;
        }

        const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
        const raw = json.choices?.[0]?.message?.content ?? "";
        const clean = sanitize(raw);

        if (clean && clean.split(/\s+/).length >= 6) {
          const norm = normalizeReview(clean);
          const isUserSeen = usedReviews.some((r) => normalizeReview(r) === norm);
          const isGlobalSeen = globalUsedReviews.has(norm);

          if (!isUserSeen && !isGlobalSeen) {
            globalUsedReviews.add(norm);
            if (globalUsedReviews.size > 1000) {
              const firstKey = globalUsedReviews.values().next().value;
              if (firstKey) globalUsedReviews.delete(firstKey);
            }
            return {
              review: clean,
              fallback: false,
              rateLimited: false,
              remaining: rate.remaining,
            };
          }
        }
      } catch (e) {
        console.error("Groq call failed:", e);
        break;
      }
    }

    const fallbackReview = pickFallback(usedReviews);
    return {
      review: fallbackReview,
      fallback: true,
      rateLimited: false,
      remaining: rate.remaining,
    };
  });
