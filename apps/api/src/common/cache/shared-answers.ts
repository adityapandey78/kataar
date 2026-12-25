/** Answers by id that take a while. Everyone who asks for one while it is worked out waits for that same answer. For one process, and nothing is kept. */
export class SharedAnswers<Answer> {
  private readonly running = new Map<string, Promise<Map<string, Answer>>>();

  /** `ask` gets only the ids that nobody is asking for already. The answer may have more in it than was asked. */
  async of(
    ids: string[],
    ask: (ids: string[]) => Promise<Map<string, Answer>>,
  ): Promise<Map<string, Answer>> {
    const fresh = ids.filter((id) => !this.running.has(id));
    if (fresh.length > 0) {
      const answers = ask(fresh).finally(() => fresh.forEach((id) => this.running.delete(id)));
      for (const id of fresh) {
        this.running.set(id, answers);
      }
    }
    const all = await Promise.all(new Set(ids.map((id) => this.running.get(id)!)));
    return new Map(all.flatMap((answers) => [...answers]));
  }
}
