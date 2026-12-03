/* The tests in this program run in Node, so they need Node's types. Puppeteer's
   typings used to pull these in as a side effect; this says it on purpose.
   App code must still not reach for Node: it ships to a browser. */
/// <reference types="node" />
