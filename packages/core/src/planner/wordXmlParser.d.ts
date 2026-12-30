type XmlTag={local:string;uri:string;attributes:Record<string,{value:string;local:string;uri:string}|undefined>};
type WordXmlParser={
 on(event:'opentag'|'closetag',handler:(value:XmlTag)=>void):void;
 on(event:'text'|'cdata'|'doctype',handler:(value:string)=>void):void;
 on(event:'error',handler:(value:Error)=>void):void;
 write(value:string):WordXmlParser;
 close():WordXmlParser;
};
export function createWordXmlParser():WordXmlParser;
