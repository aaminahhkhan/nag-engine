export function pickFreshReply(lines:readonly string[],previous:readonly string[]):string{
  const distinct=[...new Set(lines)];
  let selected=distinct[0]??'Mm?';
  let oldest=previous.lastIndexOf(selected);
  for(const line of distinct.slice(1)){
    const index=previous.lastIndexOf(line);
    if(index<oldest){selected=line;oldest=index;}
  }
  return selected;
}
