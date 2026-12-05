import { WidgetType } from './schema';

export interface Template { id: string; name: string; desc: string; items: { type: WidgetType; x: number; y: number; s?: number }[] }

export const TEMPLATES: Template[] = [
  {
    id: 'fokus', name: 'Fokus', desc: 'To-do, timer pomodoro, progres harian.',
    items: [
      { type: 'date', x: 640, y: 40 }, { type: 'clock', x: 840, y: 40 },
      { type: 'todo', x: 120, y: 120 }, { type: 'radio', x: 600, y: 300 }, { type: 'progress', x: 900, y: 300 },
      { type: 'windowRoom', x: 1280, y: 120 },
    ],
  },
  {
    id: 'kerja', name: 'Kerja', desc: 'Kalender, to-do, timer, progres, status sistem.',
    items: [
      { type: 'todo', x: 40, y: 40 }, { type: 'calendar', x: 1240, y: 40 }, { type: 'radio', x: 420, y: 60 },
      { type: 'date', x: 760, y: 60 }, { type: 'clock', x: 960, y: 60 }, { type: 'progress', x: 420, y: 400 },
      { type: 'status', x: 40, y: 700 },
    ],
  },
  {
    id: 'santai', name: 'Santai', desc: 'Polaroid, jendela, rak, jurnal, dan si pet.',
    items: [
      { type: 'shelf', x: 40, y: 40 }, { type: 'polaroids', x: 500, y: 40 }, { type: 'date', x: 1000, y: 50 }, { type: 'clock', x: 1200, y: 50 },
      { type: 'windowRoom', x: 1280, y: 200 }, { type: 'brand', x: 560, y: 340 }, { type: 'journal', x: 840, y: 440 },
      { type: 'radio', x: 100, y: 360 }, { type: 'pet', x: 0, y: 0 },
    ],
  },
];
