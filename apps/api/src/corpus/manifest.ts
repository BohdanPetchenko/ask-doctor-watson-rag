export interface Book {
  gutenbergId: number;
  title: string;
  /** A novel is one work split into chapters. A collection holds many stories. */
  kind: 'novel' | 'collection';
  /** Number of chapters, including an epilogue. Novels only. */
  chapters?: number;
  stories?: Story[];
  /** Publisher's matter starting at this line is cut off. */
  endsBefore?: string;
}

export interface Story {
  title: string;
  /** Number of numbered parts inside the story, if it has any. */
  parts?: number;
}

const story = (title: string, parts?: number): Story => ({ title, parts });

/**
 * The complete canon: 4 novels and 56 stories. Titles are written with straight quotes because
 * they are matched against normalized text. Expected counts let parsing fail loudly if Project
 * Gutenberg changes a file.
 */
export const BOOKS: Book[] = [
  { gutenbergId: 244, title: 'A Study in Scarlet', kind: 'novel', chapters: 14 },
  { gutenbergId: 2097, title: 'The Sign of the Four', kind: 'novel', chapters: 12 },
  {
    gutenbergId: 1661,
    title: 'The Adventures of Sherlock Holmes',
    kind: 'collection',
    stories: [
      story('A Scandal in Bohemia', 3),
      story('The Red-Headed League'),
      story('A Case of Identity'),
      story('The Boscombe Valley Mystery'),
      story('The Five Orange Pips'),
      story('The Man with the Twisted Lip'),
      story('The Adventure of the Blue Carbuncle'),
      story('The Adventure of the Speckled Band'),
      story("The Adventure of the Engineer's Thumb"),
      story('The Adventure of the Noble Bachelor'),
      story('The Adventure of the Beryl Coronet'),
      story('The Adventure of the Copper Beeches'),
    ],
  },
  {
    gutenbergId: 834,
    title: 'The Memoirs of Sherlock Holmes',
    kind: 'collection',
    stories: [
      story('Silver Blaze'),
      story('The Adventure of the Cardboard Box'),
      story('The Yellow Face'),
      story("The Stockbroker's Clerk"),
      story('The "Gloria Scott"'),
      story('The Musgrave Ritual'),
      story('The Reigate Squires'),
      story('The Crooked Man'),
      story('The Resident Patient'),
      story('The Greek Interpreter'),
      story('The Naval Treaty'),
      story('The Final Problem'),
    ],
  },
  { gutenbergId: 2852, title: 'The Hound of the Baskervilles', kind: 'novel', chapters: 15 },
  {
    gutenbergId: 108,
    title: 'The Return of Sherlock Holmes',
    kind: 'collection',
    stories: [
      story('The Adventure of the Empty House'),
      story('The Adventure of the Norwood Builder'),
      story('The Adventure of the Dancing Men'),
      story('The Adventure of the Solitary Cyclist'),
      story('The Adventure of the Priory School'),
      story('The Adventure of Black Peter'),
      story('The Adventure of Charles Augustus Milverton'),
      story('The Adventure of the Six Napoleons'),
      story('The Adventure of the Three Students'),
      story('The Adventure of the Golden Pince-Nez'),
      story('The Adventure of the Missing Three-Quarter'),
      story('The Adventure of the Abbey Grange'),
      story('The Adventure of the Second Stain'),
    ],
  },
  { gutenbergId: 3289, title: 'The Valley of Fear', kind: 'novel', chapters: 15 },
  {
    gutenbergId: 2350,
    title: 'His Last Bow',
    kind: 'collection',
    stories: [
      story('The Adventure of Wisteria Lodge', 2),
      story('The Adventure of the Bruce-Partington Plans'),
      story("The Adventure of the Devil's Foot"),
      story('The Adventure of the Red Circle', 2),
      story('The Disappearance of Lady Frances Carfax'),
      story('The Adventure of the Dying Detective'),
      story('His Last Bow: The War Service of Sherlock Holmes'),
    ],
  },
  {
    gutenbergId: 69700,
    title: 'The Case-Book of Sherlock Holmes',
    kind: 'collection',
    endsBefore: 'Printed in Great Britain by',
    stories: [
      story('The Adventure of the Illustrious Client'),
      story('The Adventure of the Blanched Soldier'),
      story('The Adventure of the Mazarin Stone'),
      story('The Adventure of the Three Gables'),
      story('The Adventure of the Sussex Vampire'),
      story('The Adventure of the Three Garridebs'),
      story('The Problem of Thor Bridge'),
      story('The Adventure of the Creeping Man'),
      story("The Adventure of the Lion's Mane"),
      story('The Adventure of the Veiled Lodger'),
      story('The Adventure of Shoscombe Old Place'),
      story('The Adventure of the Retired Colourman'),
    ],
  },
];
