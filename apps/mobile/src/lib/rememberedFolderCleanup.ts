// Native and non-browser runtimes do not have a browser directory grant.
export async function cleanupRememberedFolder(_owner:string):Promise<void>{}
