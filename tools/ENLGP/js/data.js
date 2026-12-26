/* 词库元数据与解析 */
(function (global) {
  var META = [
    {
      id: 'primary',
      nameKey: 'bankPrimaryName',
      descKey: 'bankPrimaryDesc',
      tagKey: 'bankPrimaryTag',
      color: 'amber',
      icon: 'seedling'
    },
    {
      id: 'junior',
      nameKey: 'bankJuniorName',
      descKey: 'bankJuniorDesc',
      tagKey: 'bankJuniorTag',
      color: 'blue',
      icon: 'layers'
    },
    {
      id: 'senior',
      nameKey: 'bankSeniorName',
      descKey: 'bankSeniorDesc',
      tagKey: 'bankSeniorTag',
      color: 'violet',
      icon: 'book'
    },
    {
      id: 'cet',
      nameKey: 'bankCetName',
      descKey: 'bankCetDesc',
      tagKey: 'bankCetTag',
      color: 'rose',
      icon: 'spark'
    }
  ];

  function parse(raw, bankId) {
    if (!raw) return [];
    return raw.trim().split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean).map(function (line, idx) {
      var f = line.split('|');
      var item = {
        id: bankId + '-' + idx,
        bankId: bankId,
        word: (f[0] || '').trim(),
        pos: (f[1] || '').trim(),
        zh: (f[2] || '').trim(),
        en: (f[3] || '').trim(),
        example: (f[4] || '').trim(),
        exampleZh: (f[5] || '').trim()
      };
      item.senses = global.buildSenses ? global.buildSenses(item) : null;
      return item;
    });
  }

  global.WORD_BANKS = META.map(function (m) {
    var words = parse((global.WORD_BANK_RAW || {})[m.id], m.id);
    return Object.assign({}, m, { words: words });
  });

  global.ALL_WORDS = global.WORD_BANKS.reduce(function (acc, b) {
    return acc.concat(b.words);
  }, []);

  global.WORD_BY_ID = {};
  global.ALL_WORDS.forEach(function (w) { global.WORD_BY_ID[w.id] = w; });
})(window);
