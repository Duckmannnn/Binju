export type AnimalKind = "pet" | "zoo" | "wild";
export type MediaSource = "camera" | "imported";

export type EncounterPhoto = {
  uri: string;
  source: MediaSource;
  width: number;
  height: number;
  capturedAt: string;
};

export type EncounterInput = {
  photo: EncounterPhoto;
  animalLabel: string;
  animalKind: AnimalKind;
  observedAt: string;
};

export type SaveAttempt = {
  encounterId: string;
  mediaId: string;
  ownerId: string;
  objectPath: string;
  imageBytes: ArrayBuffer;
  animalLabel: string;
  animalKind: AnimalKind;
  observedAt: string;
  mediaSource: MediaSource;
};

export type SavedEncounter = {
  id: string;
  animalLabel: string;
  animalKind: AnimalKind;
  observedAt: string;
  visibility: "private" | "friends" | "public";
  mediaSource: MediaSource | null;
  imageUrl: string | null;
};
