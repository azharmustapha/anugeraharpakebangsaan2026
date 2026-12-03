import test from 'node:test';
import assert from 'node:assert/strict';
import * as program from '../../lib/cabutan-program.ts';

const winner = ordinal => ({
  id: `draw-${String(ordinal).padStart(3, '0')}`, peserta_id: `person-${ordinal}`,
  perhimpunan_id: 'event', nama_pegawai: `Pegawai ${ordinal}`, bahagian_unit: 'Unit A',
  no_pasport: ordinal + 5,
  dicipta_pada: new Date(Date.UTC(2026, 9, 28, 0, 0, ordinal)).toISOString(),
});
const history = count => Array.from({ length: count }, (_, i) => winner(i + 1));

test('174 prizes ascend through 82 and 82 ordinary draws then count down ten main prizes', () => {
  assert.equal(program.TOTAL_DRAW_COUNT, 174);
  for (const [index, slot, prizeNumber] of [
    [0, 1, 11], [81, 1, 92], [82, 2, 93], [163, 2, 174], [164, 'grand', 10], [173, 'grand', 1],
  ]) {
    const assignment = { slot, ordinal: index + 1, prizeNumber };
    assert.deepEqual(program.getDrawAssignment(index), assignment);
    assert.deepEqual(program.getPrizeAssignment(prizeNumber), assignment);
  }
  for (const index of [-1, 0.5, NaN, Infinity, 174, 1000]) assert.equal(program.getDrawAssignment(index), null);
  for (const prize of [-1, 0, 0.5, NaN, Infinity, 175]) assert.equal(program.getPrizeAssignment(prize), null);
});

test('boards keep ascending prizes and chronological winners without changing participant numbers', () => {
  const winners = history(85).reverse(), originalIds = winners.map(row => row.id);
  const first = program.getWinnerBoard(winners, 1), second = program.getWinnerBoard(winners, 2);
  assert.equal(first.length, 82);
  assert.equal(first[0].prizeNumber, 11);
  assert.equal(first[0].winner.no_pasport, 6);
  assert.equal(first.at(-1).winner.id, 'draw-082');
  assert.equal(first.at(-1).prizeNumber, 92);
  assert.equal(second.length, 82);
  assert.equal(second[0].prizeNumber, 93);
  assert.equal(second[0].winner.id, 'draw-083');
  assert.equal(second[2].winner.id, 'draw-085');
  assert.equal(second[3].winner, null);
  assert.equal(second.at(-1).prizeNumber, 174);
  assert.deepEqual(winners.map(row => row.id), originalIds);
});

test('main prizes begin with winner 165 and stop at winner 174', () => {
  const winners = history(177).reverse(), grand = program.getGrandPrizeWinners(winners);
  assert.equal(grand.length, 10);
  assert.equal(grand[0].id, 'draw-165');
  assert.equal(grand.at(-1).id, 'draw-174');
  assert.equal(program.getWinnerBoard(winners, 2).at(-1).winner.id, 'draw-164');
  assert.deepEqual(program.getGrandPrizeWinners(history(164)), []);
  assert.equal(program.getNextDrawAssignment(history(174)), null);
});

test('empty boards retain every placeholder and participant numbers preserve leading zeroes', () => {
  assert.equal(program.getWinnerBoard([], 1).length, 82);
  assert.equal(program.getWinnerBoard([], 2).length, 82);
  assert.ok(program.getWinnerBoard([], 1).every(cell => cell.winner === null));
  assert.ok(program.getWinnerBoard([], 2).every(cell => cell.winner === null));
  assert.equal(program.formatDrawNumber(6), '0006');
  assert.equal(program.formatDrawNumber(1200), '1200');
  assert.equal(program.formatDrawNumber(12345), '12345');
  for (const value of [undefined, null, 0, -1, 1.5, NaN, Infinity]) assert.equal(program.formatDrawNumber(value), '—');
});

test('slot ranges expose the agreed 11–92 and 93–174 prize labels', () => {
  assert.deepEqual(program.getDrawSlotRange(1), { firstOrdinal: 1, lastOrdinal: 82, firstPrize: 11, lastPrize: 92, total: 82 });
  assert.deepEqual(program.getDrawSlotRange(2), { firstOrdinal: 83, lastOrdinal: 164, firstPrize: 93, lastPrize: 174, total: 82 });
});

test('tablet and main screen labels use the same programme', () => {
  for (const [index, expected] of [
    [0, 'Cabutan ke - 11 · Slot 1'], [81, 'Cabutan ke - 92 · Slot 1'],
    [82, 'Cabutan ke - 93 · Slot 2'], [163, 'Cabutan ke - 174 · Slot 2'],
    [164, 'Cabutan ke - 10 · Hadiah utama'], [173, 'Cabutan ke - 01 · Hadiah utama'],
  ]) assert.equal(program.formatDrawPosition(program.getDrawAssignment(index)), expected);
  assert.equal(program.formatDrawPosition(null), 'Cabutan ke - —');
});

test('equal timestamps retain a stable order on the board', () => {
  const a = winner(1), b = { ...winner(2), dicipta_pada: a.dicipta_pada };
  assert.deepEqual(program.getWinnerBoard([b, a], 1).slice(0, 2).map(cell => cell.winner.id), ['draw-001', 'draw-002']);
});

test('explicit main prizes and absent attempts do not shift ordinary boards', () => {
  const ordinary = history(164);
  const absent = { ...winner(165), nombor_hadiah: 3, status_pemenang: 'tidak_hadir' };
  const replacement = { ...winner(166), nombor_hadiah: 3, status_pemenang: 'menunggu' };
  const winners = [...ordinary, absent, replacement];
  assert.equal(program.getWinnerAssignment(winners, replacement.id).prizeNumber, 3);
  assert.equal(program.getWinnerAssignment(winners, replacement.id).ordinal, 172);
  assert.deepEqual(program.getGrandPrizeWinners(winners).map(row => row.id), [replacement.id]);
  assert.equal(program.getWinnerBoard(winners, 2).at(-1).winner.id, 'draw-164');
  const choices = program.getMainPrizeChoices(winners);
  assert.equal(choices.length, 10);
  assert.equal(choices[0].prizeNumber, 10);
  assert.equal(choices[7].winner.id, replacement.id);
  assert.equal(choices[9].prizeNumber, 1);
  assert.equal(program.getNextDrawAssignment([...ordinary, absent], 3).prizeNumber, 3);
});

test('explicit ordinary identity survives shuffled history and a missing prize', () => {
  const winners = [{ ...winner(2), nombor_hadiah: 12 }, { ...winner(1), nombor_hadiah: 11 }];
  assert.equal(program.getWinnerBoard(winners, 1)[0].winner.id, 'draw-001');
  assert.equal(program.getNextDrawAssignment(winners).prizeNumber, 13);
  assert.equal(program.getNextDrawAssignment(winners.slice(0, 1)).prizeNumber, 11);
});

test('resolved main-prize retries restore their result without rolling again', () => {
  assert.equal(program.shouldReplayDraw({ ...winner(165), nombor_hadiah: 3, status_pemenang: 'disahkan' }, true), false);
  assert.equal(program.shouldReplayDraw({ ...winner(165), nombor_hadiah: 3, status_pemenang: 'menunggu' }, true), true);
  assert.equal(program.shouldReplayDraw({ ...winner(165), nombor_hadiah: 3, status_pemenang: 'tidak_hadir' }, true), false);
  assert.equal(program.shouldReplayDraw({ ...winner(164), nombor_hadiah: 174, status_pemenang: 'disahkan' }, true), true);
});

test('an old main prize can be replaced after upgrade before newly added ordinary prizes', () => {
  const ordinary = history(154);
  const absent = { ...winner(155), nombor_hadiah: 3, status_pemenang: 'tidak_hadir' };
  assert.equal(program.getNextDrawAssignment([...ordinary, absent], 3).prizeNumber, 3);
  assert.equal(program.getNextDrawAssignment([...ordinary, absent]).prizeNumber, 165);
  assert.equal(program.getNextDrawAssignment(ordinary, 3).prizeNumber, 165);
  const replacement = { ...winner(156), nombor_hadiah: 3, status_pemenang: 'disahkan' };
  assert.equal(program.getNextDrawAssignment([...ordinary, absent, replacement], 3).prizeNumber, 165);
});

test('ordinary live winners clear only after a complete slot', () => {
  assert.equal(program.getRestingDrawWinner([]), null);
  for (const count of [1, 81, 83, 163]) {
    const winners = history(count);
    assert.equal(program.getRestingDrawWinner(winners)?.id, winners.at(-1).id);
  }
  for (const count of [82, 164]) assert.equal(program.getRestingDrawWinner(history(count)), null);
});

test('confirmed main prizes clear before the next draw while unresolved winners remain visible', () => {
  const ordinary = history(164);
  const main = { ...winner(165), nombor_hadiah: 3, status_pemenang: 'menunggu' };
  assert.equal(program.getRestingDrawWinner([...ordinary, main]), main);
  const confirmed = { ...main, status_pemenang: 'disahkan' };
  assert.equal(program.getRestingDrawWinner([...ordinary, confirmed]), null);
  const absent = { ...main, status_pemenang: 'tidak_hadir' };
  assert.equal(program.getRestingDrawWinner([...ordinary, absent]), absent);
  for (const count of [165, 174]) assert.equal(program.getRestingDrawWinner(history(count)), null);
  const next = { ...winner(166), nombor_hadiah: 10, status_pemenang: 'menunggu' };
  assert.equal(program.getRestingDrawWinner([...ordinary, confirmed, next]), next);
  assert.equal(program.getMainPrizeChoices([...ordinary, confirmed]).find(prize => prize.prizeNumber === 3).winner, confirmed);
});

test('clearing the live display keeps every winner on its slot board', () => {
  const winners = history(164).reverse();
  const ids = winners.map(row => row.id);
  assert.equal(program.getRestingDrawWinner(winners), null);
  assert.equal(program.getWinnerBoard(winners, 1).filter(row => row.winner).length, 82);
  assert.equal(program.getWinnerBoard(winners, 2).filter(row => row.winner).length, 82);
  assert.deepEqual(winners.map(row => row.id), ids);
});

test('an explicit final prize does not clear the live display while its slot has gaps', () => {
  const final = { ...winner(1), nombor_hadiah: 92 };
  assert.equal(program.getRestingDrawWinner([final]), final);
  const main = { ...winner(165), nombor_hadiah: 3, status_pemenang: 'menunggu' };
  assert.equal(program.getRestingDrawWinner([...history(164), main])?.id, main.id);
});
