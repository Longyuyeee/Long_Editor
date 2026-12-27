// Applied to the pinned, readable worker at build time. Keep the upstream
// license, original package and PDF bytes intact.
export function boundPdfLookahead(source) {
  function replaceOnce(before, after) {
    if (source.split(before).length !== 2) {
      throw new Error('PDF.js worker changed. Review the indirect object lookahead fix.')
    }
    source = source.replace(before, after)
  }
  replaceOnce('/**\n * @licstart', '/*!\n * @licstart')
  replaceOnce('/**\n * pdfjsVersion = 6.2.108\n', '/*!\n * pdfjsVersion = 6.2.108 (LongEdit: bound indirect object lookahead)\n')
  // fetchUncompressed creates a private parser, reads one object and discards
  // it. Only that parser may stop looking ahead at the endobj token. Shared
  // parsers for streams, xrefs, compressed objects and recovery are unchanged.
  const readObject = 'xrefEntry = this.encrypt && !suppressEncryption ? parser.getObj('
  replaceOnce(readObject, 'parser.singleIndirectObject = true;\n    ' + readObject)
  const shift = 'if (this.buf2 instanceof Cmd && this.buf2.cmd === "ID") {'
  replaceOnce(shift, `if (this.singleIndirectObject && isCmd(this.buf2, "endobj")) {
      this.buf1 = this.buf2;
      this.buf2 = EOF;
    } else ` + shift)
  return source
}
