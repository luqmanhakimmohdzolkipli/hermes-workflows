// Rebuild from this tree. Install the exact versions in BUILD.md before running.
const es=require('esbuild');
es.buildSync({entryPoints:['src/main.jsx'],outfile:'desktop/plugin.js',bundle:true,charset:'utf8',format:'esm',target:'chrome125',jsx:'automatic',loader:{'.css':'text'},legalComments:'inline',external:['@hermes/plugin-sdk','react','react/jsx-runtime']});
