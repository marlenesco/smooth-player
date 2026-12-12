const audioBase = "https://raw.githubusercontent.com/marlenesco/smooth-player/abe7b6b529dfa2f0322d7e966af0d28d6601dc41/examples/audio";

export const playlists = [
  {
    id: "demo",
    title: "Demo Tracks",
    tracks: [
      {
        id: "ckt-rip",
        src: `${audioBase}/CKT-RIP.mp3`,
        metadata: { title: "CKT-RIP" },
      },
      {
        id: "cosmic-funk",
        src: `${audioBase}/Cosmic_Funk.mp3`,
        metadata: { title: "Cosmic Funk" },
      },
      {
        id: "feel-the-beat",
        src: `${audioBase}/Feel-the-Beat.mp3`,
        metadata: { title: "Feel the Beat" },
      },
    ],
  },
  {
    id: "helix",
    title: "SoundHelix",
    tracks: [1, 2, 3].map((number) => ({
      id: `soundhelix-${number}`,
      src: `${audioBase}/SoundHelix-Song-${number}.mp3`,
      metadata: { title: `SoundHelix Song ${number}`, artist: "SoundHelix" },
    })),
  },
];
