export const examples = {
  independent: {
    name: '亂序執行',
    description: {
      zh: '當 R2 等待記憶體資料時，後面的獨立指令仍可先執行。觀察 R3、R4 何時得到結果。',
      en: 'While R2 waits for memory data, later independent instructions can run ahead. Watch when R3 and R4 get their results.',
    },
    source: 'lw R1, R0, #0\nadd R2, R1, R1\naddi R3, R0, #7\naddi R4, R0, #5\nadd R5, R3, R4\nsw R5, R0, #16\nlw R6, R0, #16',
    expected: { registers: { 2: 0, 3: 7, 4: 5, 5: 12, 6: 12 }, memory: { 16: 12 } },
  },
  dependencies: {
    name: '暫存器相依',
    description: {
      zh: '同一個 R3 被重複寫入。觀察重新命名的標籤，以及結果匯流排如何喚醒等待中的指令。',
      en: 'R3 is written more than once. Follow its renaming tags and see how the result bus wakes instructions waiting for data.',
    },
    source: 'addi R1, R0, #100\naddi R2, R0, #200\nadd R3, R1, R2\nadd R4, R1, R3\nadd R3, R4, R3\naddi R1, R5, #400\nadd R5, R1, R2',
    expected: { registers: { 1: 400, 2: 200, 3: 700, 4: 400, 5: 600 }, memory: {} },
  },
  memory: {
    name: '記憶體讀寫',
    description: {
      zh: '把兩個累加器存進記憶體，再執行三輪讀取、相加、寫回。完成後位址 0x10 = 12、0x14 = 15。',
      en: 'Store two accumulators, then run three rounds of load, add, and store. The final words are 0x10 = 12 and 0x14 = 15.',
    },
    source: [
      'addi R1, R0, #0', 'addi R2, R0, #16', 'sw R1, R2, #0', 'sw R1, R2, #4', 'addi R3, R0, #4', 'addi R4, R0, #5',
      ...Array.from({ length: 3 }, () => ['lw R1, R2, #0', 'add R1, R3, R1', 'sw R1, R2, #0', 'lw R1, R2, #4', 'add R1, R4, R1', 'sw R1, R2, #4']).flat(),
    ].join('\n'),
    expected: { registers: { 1: 15 }, memory: { 16: 12, 20: 15 } },
  },
};
