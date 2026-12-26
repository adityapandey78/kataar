export const readField = (form: HTMLFormElement, name: string): string =>
  String(new FormData(form).get(name));
