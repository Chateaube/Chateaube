import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaItems, spread, daysOf, periodText, hoursText, draftToEvent, eventToDraft, draftErrors, toIcs, eventsForFamilies } from '../src/rules/agenda.js';

const D = { title: ' Bac blanc ', place: '', agenda: 'EXAMENS', classes: ['Terminale STMG'], staffTime: false, from: '2027-02-04', to: '2027-02-09', whole: false, start: '07:30', end: '11:30' };
const bac = { id: 'b', ...draftToEvent(D) };

test('agenda : examens blancs sur plusieurs jours, visibles chaque jour sauf le dimanche', () => {
  assert.equal(bac.title, 'Bac blanc'); assert.equal(bac.end, '2027-02-09'); assert.equal(bac.dayStart, '07:30');
  const list = spread(agendaItems({ events: [bac], cls: 'Terminale STMG' }), '2027-02-05');
  assert.deepEqual(list.map((i) => i.date), ['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-08', '2027-02-09']);
  assert.equal(new Set(list.map((i) => i.id)).size, 5);
  assert.equal(hoursText(list[0]), '07h30–11h30'); assert.equal(list[0].period, 'du 4 au 9 février');
  assert.equal(agendaItems({ events: [bac], cls: '3e' }).length, 0);
});
test('agenda : longue période une seule fois, sous aujourd\'hui si commencée ; vacances aussi', () => {
  const long = { id: 'p', agenda: 'EXAMENS', date: '2027-01-18', end: '2027-03-11', allDay: true, title: 'Vœux', classes: [] };
  assert.deepEqual(spread(agendaItems({ events: [long], staff: true }), '2027-02-01').map((i) => i.date), ['2027-02-01']);
  assert.deepEqual(spread(agendaItems({ events: [long], staff: true }), '2027-01-01').map((i) => i.date), ['2027-01-18']);
  assert.equal(spread(agendaItems({ events: [{ ...long, id: 'cal-v', end: '2027-01-25' }], staff: true }), '2027-01-01').length, 1);
});
test('agenda : modifier garde le reste et passe d\'une période à un jour sans trace', () => {
  assert.deepEqual(eventToDraft(bac), { ...D, title: 'Bac blanc' });
  const un = draftToEvent({ ...eventToDraft(bac), to: '' }, { ...bac, extra: 1 });
  assert.equal(un.id, 'b'); assert.equal(un.extra, 1); assert.equal(un.start, '07:30'); assert.equal(un.end, '11:30');
  assert.ok(!('allDay' in un) && !('dayStart' in un));
  const jour = draftToEvent({ ...eventToDraft(un), whole: true }, un);
  assert.equal(jour.allDay, true); assert.ok(!('start' in jour) && !('end' in jour));
  assert.equal(eventToDraft({ id: 'c', date: '2026-12-11', start: '12:15', end: '', title: 'Conseil', classes: [] }).end, '');
});
test('agenda : erreurs de saisie et textes', () => {
  assert.equal(draftErrors(D).length, 0); assert.equal(draftErrors({ ...D, to: '2027-02-01' }).length, 1); assert.equal(draftErrors({ ...D, end: '07:00' }).length, 1); assert.equal(draftErrors({ ...D, title: ' ' }).length, 1);
  assert.equal(periodText({ date: '2027-01-30', end: '2027-02-01' }), 'du 30 janvier au 1er février'); assert.equal(periodText({ date: '2027-01-30', start: '08:00', end: '09:00' }), '');
  assert.deepEqual(daysOf({ date: '2027-02-07' }), ['2027-02-07']);
});
test('agenda : fichier Google, un rendez-vous par jour ; heure cachée aux élèves mais période gardée', () => {
  const ics = toIcs(agendaItems({ events: [bac], staff: true }), 'x');
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 5); assert.match(ics, /DTSTART;TZID=Indian\/Antananarivo:20270204T073000/);
  const e = eventsForFamilies([{ ...bac, staffTime: true }])[0];
  assert.equal(e.end, '2027-02-09'); assert.ok(!('dayStart' in e));
  const vu = agendaItems({ events: [{ ...bac, staffTime: true }], cls: 'Terminale STMG' })[0];
  assert.equal(vu.end, '2027-02-09'); assert.equal(vu.dayStart, undefined);
});
