import { timeAgo } from './time-ago.pipe';

describe('timeAgo', () => {
  // Hora local: el pipe habla del calendario de quien lee.
  const now = new Date(2026, 11, 14, 1, 0);
  const at = (...args: [number, number, number, number, number]) => timeAgo(new Date(...args).toISOString(), now);

  it('cuenta minutos y horas durante el primer día', () => {
    expect(at(2026, 11, 14, 1, 0)).toBe('ahora');
    expect(at(2026, 11, 14, 0, 55)).toBe('hace 5 min');
    expect(at(2026, 11, 13, 22, 0)).toBe('hace 3 h');
  });

  it('después cuenta días de calendario, no bloques de 24 horas', () => {
    expect(at(2026, 11, 13, 0, 30)).toBe('ayer');
    // 29 horas antes, pero ya es el día anterior a ayer.
    expect(at(2026, 11, 12, 20, 0)).toBe('anteayer');
    expect(at(2026, 11, 10, 9, 0)).toBe('hace 4 días');
  });

  it('desde una semana da la fecha, con el año solo si es otro', () => {
    expect(at(2026, 11, 2, 9, 0)).toBe('2 dic');
    expect(at(2025, 10, 30, 9, 0)).toBe('30 nov 2025');
  });
});
