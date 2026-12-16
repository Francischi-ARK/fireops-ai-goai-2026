// Event-scoped state for the browser demo. Live incident facts always come from the API.
window.FireOpsBattleReview = (() => {
  const read = key => { try { return JSON.parse(sessionStorage.getItem('fireops:review:v1:'+key)) } catch { return null } };
  const write = (key,value) => { try { sessionStorage.setItem('fireops:review:v1:'+key,JSON.stringify(value)); return true } catch { return false } };
  function wordFile(lines) {
    const enc = new TextEncoder(), xml = str => String(str).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
    const entries = Object.entries({
      '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml':'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+lines.map(line=>'<w:p><w:r><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>').join('')+'<w:sectPr/></w:body></w:document>'
    });
    // OpenXML ZIP, stored entries. Content is generated from this event, never from an example file.
    const header=(length,fields)=>{const buf=new Uint8Array(length), view=new DataView(buf.buffer);for(const [offset,size,value] of fields)view['setUint'+size](offset,value,true);return buf};
    const local=[],directory=[]; let pos=0, dirSize=0;
    for(const [key,body] of entries){const name=enc.encode(key),data=enc.encode(body);let crc=-1;for(const b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}crc=(~crc)>>>0;
      const lh=header(30,[[0,32,0x04034b50],[4,16,20],[12,16,33],[14,32,crc],[18,32,data.length],[22,32,data.length],[26,16,name.length]]);
      const ch=header(46,[[0,32,0x02014b50],[4,16,20],[6,16,20],[14,16,33],[16,32,crc],[20,32,data.length],[24,32,data.length],[28,16,name.length],[42,32,pos]]);
      local.push(lh,name,data);directory.push(ch,name);pos+=30+name.length+data.length;dirSize+=46+name.length;
    }
    const end=header(22,[[0,32,0x06054b50],[8,16,entries.length],[10,16,entries.length],[12,32,dirSize],[16,32,pos]]);
    return new Blob([...local,...directory,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
  }
  function download(page,id){const copy=page.cloneNode(true);copy.querySelectorAll('nav,button,a,.review-boundary').forEach(n=>n.remove());const lines=[...copy.querySelectorAll('h1,h2,h3,p,dt,dd,li,.review-participants strong,.review-meeting-time strong')].map(n=>n.textContent.trim()).filter(Boolean);const url=URL.createObjectURL(wordFile(lines));const a=document.createElement('a');a.href=url;a.download='FireOps-出警战评-'+String(id).replace(/[^\w.-]/g,'_')+'.docx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000)}
  return {read,write,download};
})();
