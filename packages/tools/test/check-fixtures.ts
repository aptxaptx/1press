/** Shared inline fixtures for the taste checker tests. */

export const AI_LANDING = `import React from 'react';

const features = [
  { icon: '🚀', title: 'Blazing fast', body: 'Supercharge your workflow with AI-powered magic.' },
  { icon: '✨', title: 'Seamless sync', body: 'Effortlessly unlock the future of collaboration.' },
  { icon: '🔒', title: 'Secure', body: 'World-class security for every team.' },
];

export default function Landing() {
  return (
    <main className="min-h-screen bg-gray-950 text-white font-sans">
      <section className="flex flex-col items-center text-center py-24 px-6">
        <span className="text-xs uppercase tracking-widest text-indigo-300 mb-4">Introducing v2</span>
        <h1 className="text-6xl font-extrabold bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 bg-clip-text text-transparent">
          Supercharge your workflow
        </h1>
        <p className="mt-6 text-xl text-gray-500 max-w-2xl">
          The revolutionary platform that helps teams ship 10x faster.
        </p>
        <div className="mt-10 flex gap-4">
          <button className="px-8 py-4 rounded-full bg-gradient-to-r from-indigo-600 to-purple-600 text-lg font-semibold shadow-2xl shadow-purple-500/50 animate-pulse">
            Get started free 🚀
          </button>
          <a href="#demo" className="h-8 px-3 text-sm font-medium text-gray-400 outline-none">Watch demo</a>
        </div>
      </section>
      <section className="grid grid-cols-3 gap-7 px-6 py-[50px]">
        {features.map((f) => (
          <div key={f.title} className="rounded-2xl shadow-xl bg-gray-900 p-[30px] backdrop-blur-lg">
            <div className="text-4xl mb-3">{f.icon}</div>
            <h3 className="text-2xl font-bold">{f.title}</h3>
            <p className="text-base font-light text-gray-600 mt-2">{f.body}</p>
          </div>
        ))}
      </section>
      <footer className="text-sm text-gray-500 py-10">Made with ❤️ by the team</footer>
    </main>
  );
}
`;

export const RESTRAINED_CSS = `:root {
  --canvas: #ffffff;
  --surface: #ffffff;
  --ink: #1d1d1f;
  --muted: #6e6e73;
  --line: #d2d2d7;
  --accent: #0071e3;
  --danger: #c4332b;
}

body {
  margin: 0;
  background: var(--canvas);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  font-size: 16px;
  font-weight: 400;
  line-height: 1.6;
}

h1, h2 {
  font-family: -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
  font-weight: 600;
  line-height: 1.06;
}
h1 { font-size: 40px; margin: 0 0 24px; }
h2 { font-size: 28px; margin: 0 0 16px; }

.muted { color: var(--muted); font-size: 14px; }

.card {
  background: var(--surface);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 24px;
}

.stack { display: grid; gap: 16px; }

.button {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 20px;
  border-radius: 10px;
  background: var(--accent);
  color: #ffffff;
  font-weight: 500;
}
.button:hover { background: #4a36c4; }
.button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.button:disabled { opacity: 0.5; cursor: not-allowed; }

.field-error { color: var(--danger); font-size: 14px; }
`;

export const PLAIN_HTML = `<!doctype html>
<html>
<head>
<style>
  a:focus, button:focus { outline: none; }
  body { font-family: Georgia, serif; }
</style>
</head>
<body>
  <h1>Our team</h1>
  <img src="team.jpg">
  <img src="office.jpg" alt="The office in Lisbon">
  <a href="/contact">Contact</a>
</body>
</html>`;

export const LOW_CONTRAST_CSS = `.note { color: #999; background: #fff; font-size: 16px; }`;
