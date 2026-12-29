import type { AlarmItem, EmotionTag, NoteItem, ScheduleEvent, TaskItem } from '../types';

export interface OfflineCommandResult {
  handled: boolean;
  reply?: string;
  emotion?: EmotionTag;
  action?:
    | { type: 'shutdown' }
    | { type: 'sleep' }
    | { type: 'circle-search' }
    | { type: 'set-alarm'; time24: string; label: string }
    | { type: 'add-note'; title: string; content: string }
    | { type: 'add-task'; title: string; dueDate: string; dueTime?: string }
    | { type: 'add-schedule'; title: string; date: string; time: string }
    | { type: 'answer-call' }
    | { type: 'decline-call' }
    | { type: 'lock-device' }
    | { type: 'launch-app'; appQuery: string }
    | { type: 'send-message'; platform: 'WhatsApp' | 'SMS' | 'Telegram' | 'Email'; recipient: string; text: string };
}

export interface OfflineContextSnapshot {
  notes: NoteItem[];
  alarms: AlarmItem[];
  tasks: TaskItem[];
  schedule: ScheduleEvent[];
  hasRingingCall: boolean;
  language: 'auto' | 'en' | 'bn';
}

function hasBanglaChars(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function parseTimeString(raw: string): string | null {
  // Matches e.g. "7:30 am", "7 am", "19:45", "7.30 pm"
  const m = raw.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?\b/i);
  if (!m) return null;
  let hh = parseInt(m[1], 10);
  const mm = m[2] ? parseInt(m[2], 10) : 0;
  if (hh > 23 || mm > 59) return null;
  const ampm = (m[3] || '').toLowerCase();
  if (ampm.startsWith('p') && hh < 12) hh += 12;
  if (ampm.startsWith('a') && hh === 12) hh = 0;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function matchOfflineCommand(
  rawInput: string,
  ctx: OfflineContextSnapshot
): OfflineCommandResult {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const preferBn = ctx.language === 'bn' || hasBanglaChars(input);

  // 1. Voice shutdown commands ("Goodbye Ella", "Shutdown Ella", etc.)
  if (
    /^(goodbye|good bye|bye|bye bye|shut ?down|turn off|power off|exit|quit|close)\s+(ella|assistant)\b/i.test(lower) ||
    /\b(goodbye ella|shutdown ella|shut down ella|turn off ella)\b/i.test(lower) ||
    /বিদায়\s*এলা|এলা\s*(বন্ধ|শাটডাউন|বিদায়)|শাটডাউন\s*এলা/.test(input)
  ) {
    return {
      handled: true,
      emotion: 'warm',
      reply: preferBn
        ? 'বিদায় কায়সিন! আমি এখন আমার সেশন বন্ধ করছি। ডাকলেই আবার ফিরে আসবো! ♡'
        : "Goodbye Kaysin! Shutting down my active session now. Wake me anytime you need me! ♡",
      action: { type: 'shutdown' },
    };
  }

  // 2. Sleep / power-save command
  if (
    /\b(go to sleep|sleep mode|enter sleep|power save)\b/i.test(lower) ||
    /ঘুমিয়ে যাও|স্লিপ মোড/.test(input)
  ) {
    return {
      handled: true,
      emotion: 'calm',
      reply: preferBn
        ? 'ঠিক আছে, আমি স্লিপ মোডে যাচ্ছি। দরকার হলে ট্যাপ করো!'
        : 'Entering offline sleep mode to save battery. Tap anytime to wake me!',
      action: { type: 'sleep' },
    };
  }

  // 3. Offline Incoming Call Answer / Decline
  if (
    ctx.hasRingingCall &&
    (/\b(answer|pick up|accept|take)\b(\s+(the|this|incoming|my))?\s+(call|phone)\b/i.test(lower) ||
      /^(answer|pick up|accept|hello|yes)$/i.test(lower) ||
      /ফোন ধরো|কল ধরো|রিসিভ করো/.test(input))
  ) {
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn ? 'কলটি রিসিভ করছি কায়সিন!' : 'Answering the incoming call right now!',
      action: { type: 'answer-call' },
    };
  }

  if (
    ctx.hasRingingCall &&
    (/\b(decline|reject|hang up|ignore|dismiss)\b(\s+(the|this|incoming|my))?\s+(call|phone)\b/i.test(lower) ||
      /^(decline|reject|hang up|ignore|no)$/i.test(lower) ||
      /কল কাটো|কেটে দাও|ডিক্লাইন/.test(input))
  ) {
    return {
      handled: true,
      emotion: 'calm',
      reply: preferBn ? 'কলটি কেটে দিচ্ছি।' : 'Declining the incoming call.',
      action: { type: 'decline-call' },
    };
  }

  // 4. Circle to Search
  if (
    /\b(circle to search|analyze screen|summarize screen|scan screen|screen summary)\b/i.test(lower) ||
    /স্ক্রিন (সার্চ|বিশ্লেষণ|দেখো)/.test(input)
  ) {
    return {
      handled: true,
      emotion: 'curious',
      reply: preferBn
        ? 'সার্কেল টু সার্চ চালু করছি — স্ক্রিনের যেকোনো অংশ গোল করে চিহ্নিত করো!'
        : 'Opening Circle to Search — circle any part of the screen to analyze and summarize!',
      action: { type: 'circle-search' },
    };
  }

  // 5. Device Lock command (requires explicit permission + user auth)
  if (
    /\b(lock (the |my )?(device|phone|screen|tv)|screen lock)\b/i.test(lower) ||
    /ফোন লক|স্ক্রিন লক|ডিভাইস লক/.test(input)
  ) {
    return {
      handled: true,
      emotion: 'calm',
      reply: preferBn
        ? 'ডিভাইস লক করার আগে আপনার অনুমতি ও পিন/বায়োমেট্রিক যাচাই প্রয়োজন।'
        : 'Device lock is a protected system action — please confirm permission and authenticate.',
      action: { type: 'lock-device' },
    };
  }

  // 6. Time & Date Announcement (100% offline)
  if (
    /\b(what('?s| is) the time|tell( me)? the time|current time|what time is it)\b/i.test(lower) ||
    /কয়টা বাজে|সময় কত|এখন কয়টা/.test(input)
  ) {
    const now = new Date();
    const tStr = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const dStr = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn
        ? `এখন সময় ${tStr}, আর আজ ${dStr}।`
        : `Right now it's ${tStr} on ${dStr}.`,
    };
  }

  if (
    /\b(what('?s| is) the date|today'?s date|what day is it)\b/i.test(lower) ||
    /আজকের তারিখ|আজ কি বার/.test(input)
  ) {
    const dStr = new Date().toLocaleDateString([], {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn ? `আজ ${dStr}।` : `Today is ${dStr}.`,
    };
  }

  // 7. Set Alarm or Countdown Timer (100% offline)
  const timerMatch = lower.match(/\bset\s+(?:a\s+)?(\d+)\s*(minute|min|second|sec|hour|hr)s?\s+timer\b/i);
  if (timerMatch) {
    const qty = Math.max(1, parseInt(timerMatch[1], 10));
    const unit = timerMatch[2].toLowerCase();
    const ms = unit.startsWith('h') ? qty * 3600_000 : unit.startsWith('m') ? qty * 60_000 : qty * 1000;
    const target = new Date(Date.now() + ms);
    const time24 = `${String(target.getHours()).padStart(2, '0')}:${String(target.getMinutes()).padStart(2, '0')}`;
    const label = `${qty} ${unit} timer`;
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn
        ? `${qty} মিনিটের টাইমার সেট করেছি (${time24}-এ বাজবে)!`
        : `Set a ${label} — I'll ring offline at ${target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}!`,
      action: { type: 'set-alarm', time24, label },
    };
  }

  if (/\b(set|create|add)\s+(an?\s+)?alarm\b|\bwake me up\b/i.test(lower) || /অ্যালার্ম/.test(input)) {
    const parsedTime = parseTimeString(lower);
    if (parsedTime) {
      const label = input.replace(/^.*?\b(for|at)\b/i, '').trim().slice(0, 40) || 'Ella Alarm';
      return {
        handled: true,
        emotion: 'happy',
        reply: preferBn
          ? `অ্যালার্ম সেট করা হয়েছে: ${parsedTime}! অফলাইনেও সময়মতো বাজবে।`
          : `Alarm set for ${parsedTime} — works completely offline!`,
        action: { type: 'set-alarm', time24: parsedTime, label },
      };
    }
  }

  // 8. Take Note / Read Notes (100% offline)
  const noteMatch = input.match(/^(?:take a note|note down|save note|create note|note:|নোট রাখো|নোট করো)\s*:?\s*(.+)$/i);
  if (noteMatch && noteMatch[1].trim()) {
    const content = noteMatch[1].trim();
    const title = content.split(/[.!?\n]/)[0].slice(0, 36) || 'Quick Note';
    return {
      handled: true,
      emotion: 'warm',
      reply: preferBn
        ? `অফলাইন নোট সেভ করেছি: "${title}"।`
        : `Saved to your offline notes: "${title}".`,
      action: { type: 'add-note', title, content },
    };
  }

  if (/\b(show|read|list)\s+(my\s+)?notes\b/i.test(lower) || /আমার নোট/.test(input)) {
    if (ctx.notes.length === 0) {
      return {
        handled: true,
        emotion: 'calm',
        reply: preferBn ? 'এখনো কোনো নোট সেভ করা নেই।' : 'You have no saved notes yet.',
      };
    }
    const summary = ctx.notes
      .slice(0, 3)
      .map((n, i) => `${i + 1}. ${n.title}`)
      .join(' · ');
    return {
      handled: true,
      emotion: 'warm',
      reply: preferBn
        ? `আপনার সাম্প্রতিক নোটগুলো (${ctx.notes.length}টি): ${summary}`
        : `You have ${ctx.notes.length} offline notes: ${summary}`,
    };
  }

  // 9. Add Task / Read Schedule (100% offline)
  const taskMatch = input.match(/^(?:add task|new task|remind me to|todo:|টাস্ক যোগ করো)\s*:?\s*(.+)$/i);
  if (taskMatch && taskMatch[1].trim()) {
    const title = taskMatch[1].trim();
    const today = new Date().toISOString().slice(0, 10);
    const parsedTime = parseTimeString(title) || undefined;
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn
        ? `টাস্ক যোগ করেছি: "${title}"।`
        : `Added offline task: "${title}".`,
      action: { type: 'add-task', title, dueDate: today, dueTime: parsedTime },
    };
  }

  const schedMatch = input.match(/^(?:schedule|plan)\s+(.+?)(?:\s+at\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?))?$/i);
  if (schedMatch && schedMatch[1].trim() && !/\b(my|today|show)\b/i.test(schedMatch[1])) {
    const title = schedMatch[1].trim();
    const time = parseTimeString(schedMatch[2] || input) || '09:00';
    const today = new Date().toISOString().slice(0, 10);
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn
        ? `শিডিউলে যোগ করেছি: ${title} (${time})।`
        : `Scheduled "${title}" at ${time} (saved offline).`,
      action: { type: 'add-schedule', title, date: today, time },
    };
  }

  if (/\b(what'?s|show|read)\s+(my\s+)?(schedule|tasks|plan|todo)\b/i.test(lower) || /আমার শিডিউল|আজকের কাজ/.test(input)) {
    const openTasks = ctx.tasks.filter((t) => !t.completed);
    const events = ctx.schedule.slice(0, 3);
    const parts: string[] = [];
    if (events.length) parts.push(`Schedule: ${events.map((e) => `${e.time} ${e.title}`).join(', ')}`);
    if (openTasks.length) parts.push(`Tasks: ${openTasks.slice(0, 3).map((t) => t.title).join(', ')}`);
    return {
      handled: true,
      emotion: 'warm',
      reply:
        parts.length > 0
          ? parts.join(' | ')
          : preferBn
            ? 'আজকের জন্য কোনো বাকি কাজ বা শিডিউল নেই।'
            : 'Your offline schedule and task list are completely clear!',
    };
  }

  // 10. Send cross-platform message intent (requires explicit permission modal)
  const msgMatch = input.match(
    /^(?:send|compose)\s+(?:a\s+)?(whatsapp|sms|text|telegram|email)\s+(?:message\s+)?to\s+(.+?)\s+(?:saying|that|:)\s+(.+)$/i
  );
  if (msgMatch) {
    const rawPlat = msgMatch[1].toLowerCase();
    const platform: 'WhatsApp' | 'SMS' | 'Telegram' | 'Email' =
      rawPlat === 'whatsapp'
        ? 'WhatsApp'
        : rawPlat === 'telegram'
          ? 'Telegram'
          : rawPlat === 'email'
            ? 'Email'
            : 'SMS';
    const recipient = msgMatch[2].trim();
    const text = msgMatch[3].trim();
    return {
      handled: true,
      emotion: 'curious',
      reply: preferBn
        ? `${recipient}-কে ${platform} মেসেজ পাঠাতে আপনার অনুমতি দরকার।`
        : `Ready to send ${platform} message to ${recipient} — please approve permission first.`,
      action: { type: 'send-message', platform, recipient, text },
    };
  }

  // 11. Launch installed app intent (requires explicit permission modal)
  const openAppMatch = input.match(
    /^(?:open|launch|start)\s+(whatsapp|telegram|youtube tv|youtube|spotify|netflix|chrome|messages|phone|camera|gmail|settings)\b/i
  );
  if (openAppMatch) {
    const appQuery = openAppMatch[1];
    return {
      handled: true,
      emotion: 'happy',
      reply: preferBn
        ? `${appQuery} চালু করার জন্য অনুমতি কনফার্ম করো।`
        : `Requesting permission to launch ${appQuery}...`,
      action: { type: 'launch-app', appQuery },
    };
  }

  return { handled: false };
}

// Pure WebAudio chime for offline alarms and incoming calls
let ringerTimer: number | null = null;

export function playOfflineRingtone(kind: 'alarm' | 'call'): void {
  stopOfflineRingtone();
  const ringOnce = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = kind === 'alarm' ? [587.33, 739.99, 880, 1174.66] : [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = kind === 'alarm' ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        const start = ctx.currentTime + idx * 0.14;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
      window.setTimeout(() => void ctx.close().catch(() => {}), 1100);
    } catch {
      // Ignore autoplay blocks gracefully
    }
  };
  ringOnce();
  ringerTimer = window.setInterval(ringOnce, kind === 'alarm' ? 2200 : 2800);
}

export function stopOfflineRingtone(): void {
  if (ringerTimer !== null) {
    window.clearInterval(ringerTimer);
    ringerTimer = null;
  }
}
