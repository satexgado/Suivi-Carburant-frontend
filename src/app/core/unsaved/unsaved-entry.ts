/** A small form that says whether something was entered, so that what closes it can ask first. */
export abstract class UnsavedEntry {
  abstract isDirty(): boolean;
  abstract discard(): void;
}
