const express = require('express');
const app = express();
 app.get('/hello', (req, res) => {
  res.send('Hello World!');
});

app.get('/attacks', (req, res) => {
  res.send([
  { from: "US", to: "IN", size: 12 },
  { from: "DE", to: "BR", size: 4 },
  { from: "CN", to: "US", size: 9 }
]);
});

app.listen(5000, () => {
  console.log('Server is running on port 5000');
});
