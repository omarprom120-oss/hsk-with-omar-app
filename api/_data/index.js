// Paid level content. Only api/level.js requires these; never served statically.
module.exports={
  'hsk22':()=>require('./hsk2_2.js'),
  'hsk23':()=>require('./hsk2_3.js'),
  'hsk24':()=>require('./hsk2_4.js'),
  'hsk25':()=>require('./hsk2_5.js'),
  'hsk26':()=>require('./hsk2_6.js'),
  'hsk32':()=>require('./hsk3_2.js'),
  'hsk33':()=>require('./hsk3_3.js'),
  'hsk34':()=>require('./hsk3_4.js'),
  'hsk35':()=>require('./hsk3_5.js'),
  'hsk36':()=>require('./hsk3_6.js'),
  'hsk37':()=>require('./hsk3_7.js'),
  'yct2':()=>require('./yct_2.js'),
  'yct3':()=>require('./yct_3.js'),
  'yct4':()=>require('./yct_4.js'),
};
