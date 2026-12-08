// LiteSpeed loads startup files with require(); bridge to the ESM server.
import('./src/server.js').catch(error => {
  console.error(error);
  process.exit(1);
});
