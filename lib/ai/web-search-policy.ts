/** Decide when a reply must be grounded in live public-web information. */
const SEARCH_REQUEST = /\b(search (the )?web|web search|look (it )?up online|google (it|search)|find (current|recent|latest|today'?s?) (news|information|price|updates?)|browse (the )?web|research (this|the|online)|sources? and citations?)\b/i;
const FRESHNESS_DEPENDENT = /\b(latest|current|currently|today|tonight|this week|this month|recent|right now|as of \d{4}|202[5-9]|news|headlines?|breaking|price|pricing today|availability|release notes|newly released|updated recently|this morning|yesterday|last night)\b/i;
const CURRENT_AFFAIRS = /\b(world news|world events?|global events?|current affairs|international affairs|geopolitics|political news|election results?|election updates?|conflict updates?|war updates?|crisis updates?|what(?:'s| is) happening (?:in|with|around)|what happened (?:in|with|to)|updates? on|developments? (?:in|on|around)|latest on|news about|headlines about|who won|who is (?:the )?(?:president|prime minister|governor|mayor|monarch|pope|secretary[- ]general))\b/i;

export function shouldUseWebSearch(message: string): boolean {
  const text = message.trim();
  if (!text || text.length > 12_000) return false;
  return SEARCH_REQUEST.test(text) || FRESHNESS_DEPENDENT.test(text) || CURRENT_AFFAIRS.test(text);
}
