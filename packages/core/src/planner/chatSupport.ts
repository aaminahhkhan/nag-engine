/** Narrow, local recognition. This is not a diagnosis or a crisis assessment. */
export function detectChatSupport(text: string): 'urgent' | 'check_in' | null {
  const message = text.toLowerCase().trim().replace(/[’‘]/g, "'").replace(/\b(?:myelf|myslef)\b/g, 'myself');
  if (/\bi (?:want|plan|intend|am going) to (?:hurt myself|kill myself|end my life|die)\b/.test(message)
      || /^(?:i wanna (?:hurt myself|kill myself|end my life|die)|i (?:don't|dont|do not) want to live anymore)(?:[.!?\s]|😭|😔)*$/u.test(message)
      || /\b(?:i'm going to (?:hurt myself|kill myself|end my life)|i (?:might|will) (?:hurt|kill) myself)\b/.test(message)) return 'urgent';
  if (/\bi (?:really |just )?(?:hate myself|feel (?:worthless|useless|like a failure|overwhelmed)|can't stand myself|am a failure)\b/.test(message)
      || /\bi'm (?:worthless|useless|a failure|overwhelmed)\b/.test(message)) return 'check_in';
  return null;
}
