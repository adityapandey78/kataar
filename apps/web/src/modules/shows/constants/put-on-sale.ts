/** What someone is asked before an event goes on sale, wherever they do it. */
export const putOnSale = (name: string) => ({
  title: `Put ${name} on sale?`,
  body: 'Buyers can see it and buy at once. The date, venue and prices can no longer be changed.',
});
