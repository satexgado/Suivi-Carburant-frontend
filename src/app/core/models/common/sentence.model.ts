/** A piece of a server-built summary sentence: plain text, or text to stress (`strong`) / flag (`warning`). */
export interface SentenceSegment {
  text: string;
  emphasis: 'strong' | 'warning' | null;
}
