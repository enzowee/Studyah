export default [
  [
    "Cell Biology",
    [
      [
        "What is the main function of mitochondria?",
        "They produce most of the cell’s ATP through cellular respiration.",
      ],
      ["Where is most DNA stored in a eukaryotic cell?", "In the nucleus."],
      ["What do ribosomes make?", "Proteins, by joining amino acids together."],
      [
        "What is osmosis?",
        "The net movement of water across a selectively permeable membrane toward a region of lower water potential.",
      ],
      [
        "What controls which substances enter or leave a cell?",
        "The plasma membrane.",
      ],
      ["Where does photosynthesis occur in plant cells?", "In chloroplasts."],
      [
        "What provides rigid support around a plant cell?",
        "The cellulose-rich cell wall.",
      ],
      [
        "What do lysosomes do?",
        "They digest and recycle materials inside cells.",
      ],
    ],
  ],
  [
    "Astronomy",
    [
      ["Which planet is closest to the Sun?", "Mercury."],
      [
        "What causes the seasons on Earth?",
        "Earth’s tilted axis changes sunlight intensity and day length as Earth orbits the Sun.",
      ],
      [
        "What is a light-year?",
        "The distance light travels through a vacuum in one year.",
      ],
      [
        "What powers the Sun?",
        "Nuclear fusion of hydrogen into helium in its core.",
      ],
      ["Which galaxy contains our solar system?", "The Milky Way."],
      [
        "What causes a lunar eclipse?",
        "Earth passes between the Sun and Moon, casting a shadow on the Moon.",
      ],
    ],
  ],
  [
    "Psychology",
    [
      [
        "What is working memory?",
        "A system that briefly holds and manipulates information for a task.",
      ],
      [
        "What is confirmation bias?",
        "The tendency to favor information that supports existing beliefs.",
      ],
      [
        "What is classical conditioning?",
        "Learning an association between two stimuli.",
      ],
      [
        "What is positive reinforcement?",
        "Adding a consequence that increases the future frequency of a behavior.",
      ],
      [
        "What is the retrieval practice effect?",
        "Recalling information strengthens later memory for it.",
      ],
      [
        "What is habituation?",
        "A decrease in response after repeated exposure to a stimulus.",
      ],
      [
        "What is metacognition?",
        "Awareness and regulation of your own thinking.",
      ],
    ],
  ],
].map(([title, items], i) => ({
  id: "sample" + i,
  title,
  cards: items.map(([question, answer]) => ({ question, answer })),
}));
