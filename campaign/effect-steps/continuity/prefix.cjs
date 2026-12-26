'use strict';

// Pure transport reconciliation. The desktop supplies its own approved owner
// snapshots or already durably accepted rows. The phone supplies a frozen
// prefix. Only an authenticated acknowledgement can trim that prefix.
module.exports = function(records,input,host) {
  const {fields,list,typed,ordered}=host.inputs;
  const {queue,transfer,server,ack}=fields(input,['queue','transfer','server','ack'],'prefix');
  const text=x=>JSON.stringify(ordered(x));
  const same=(x,y)=>text(x)===text(y);
  const hold=reason=>({status:'hold',reason,covered:[]});
  const t=typed(records,'Transfer',transfer);
  if (!server.verified || server.verified!==true || server.base.origin!==t.origin ||
      server.base.session!==t.session || server.base.digest!==t.base) return hold('owner');
  if (!t.rows.length || t.rows.length>list(queue,'queue').length ||
      new Set(queue.map(row=>row.outbox.command)).size!==queue.length ||
      t.rows.length!==server.entries.length) return hold('sequence');
  const part=queue.slice(0,t.rows.length);
  const bytes=text(part);
  if (!/^[\x20-\x7e]+$/.test(bytes) || t.bytes!==bytes.length || t.digest!==host.digestText(bytes) ||
      t.offset>t.bytes) return hold('payload');
  if (t.offset<t.bytes) return {status:'uploading',covered:[]};
  let base=server.base;
  const additions=[];
  const accepted=[];
  for (const [n,row] of part.entries()) {
    const {outbox,receipt,transaction}=fields(row,['outbox','receipt','transaction'],'prefix.row');
    const command=t.rows.at(n);
    if (!same(transaction.base,base) || command!==outbox.command ||
        receipt.command!==command || receipt.before!==base.digest || receipt.revision!==base.revision+1 ||
        receipt.after!==outbox.after || outbox.revision!==receipt.revision ||
        outbox.payload!==host.digestText(text(transaction.request)) || receipt.payload!==outbox.payload ||
        outbox.origin!==t.origin || outbox.session!==t.session) return hold('chain');
    const entry=server.entries.at(n);
    if (entry.accepted) {
      if (additions.length || !same(entry.accepted,row)) return hold('divergent');
      accepted.push(command);
    } else {
      const owner=entry.owner;
      if (!owner || !same(owner.scope.head,base) || owner.previous!==null) return hold('binding');
      const result=host.resolve(records,{owner,request:transaction.request});
      if (result.status!=='conditional' || !same(result.append.transaction,transaction) ||
          !same(result.append.receipt,receipt) || !same(result.append.outbox,outbox) ||
          host.digestText(text(result.next))!==receipt.after) return hold('divergent');
      additions.push({command,state:result.next});
    }
    base={...base,digest:receipt.after,revision:receipt.revision};
  }
  if (base.digest!==t.through) return hold('end');
  if (additions.length) return {status:'validated',expected:server.base,through:base,additions,covered:[]};
  const expected={transfer:t.id,through:t.through,digest:t.digest,covered:accepted};
  if (!ack) return {status:'resend',ack:expected,covered:[]};
  if (!same(typed(records,'Acknowledgment',ack),expected)) return hold('ack');
  return {status:'acknowledged',covered:accepted,remaining:queue.slice(t.rows.length).map(row=>row.outbox.command)};
};
