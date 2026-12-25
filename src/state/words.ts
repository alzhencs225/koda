import { randomBytes } from './seal'

// The 12 words that open a koda account. None of the 256 words below is on the
// list that crypto wallets use for seed phrases. So a wallet's seed phrase is
// always refused here, and koda words can never open a wallet.

export const WORD_COUNT = 12

export const WORDS: readonly string[] = `
  acorn almond antler apron arcade aspen attic badger bagel bakery balloon
  banjo basil beacon beaver beetle berry birch biscuit bonsai boulder bouquet
  brook bucket bumper burrow button camel candle caramel caribou carrot cashew
  cedar cello cheddar chestnut clover cobalt cobbler cobra comet compass
  condor cottage crayon crocus crouton crumb cupcake cypress daffodil dahlia
  daisy dancer dapper denim diner domino doodle drizzle dumpling easel ember
  emerald falcon feather fennel fern ferry fiddle fjord flamingo flannel flute
  freckle fudge gazelle gecko geyser glacier glider gondola gopher granite
  gravel guava gumdrop hammock harp hazel heron hickory hiker hopper horizon
  hummus hyacinth iceberg igloo indigo jackal jasmine jigsaw juniper kayak
  kettle koala lagoon lantern lavender lemur lentil licorice lilac lily llama
  locket lotus lupine macaw magnolia mandolin marigold marmot marsh marzipan
  melon meteor minnow mitten mocha moose mosaic moss mulberry mustard narwhal
  nectar nugget nutmeg oasis oatmeal ocelot octopus onyx orchid origami otter
  pancake papaya paprika parsley pasture peach pebble pecan penguin periwinkle
  petal pickle pillow pinecone pinwheel pistachio pixel platypus plum pocket
  pollen poncho poplar poppy porcupine prairie pretzel prism puddle puffin
  quail quartz quill radish raft rainbow raisin ravioli rhubarb robin rooster
  rosemary ruby saffron sandal sapphire sardine scallop scarf seagull seashell
  sequoia sesame shamrock shovel skillet skylark sleigh snail snorkel snowman
  sorbet sparrow spinach spruce squid starfish sundial swan taco tadpole
  tambourine tangerine teapot temple thicket thimble thistle toffee topaz
  toucan tractor treasure trellis truffle tugboat tulip tundra turnip
  turquoise ukulele vanilla violet vulture waffle walrus wander wasabi
  waterfall whisker willow windmill wombat yogurt zephyr zeppelin zucchini
`
  .trim()
  .split(/\s+/)

/** One byte picks one of the 256 words, so 12 words are 96 random bits. */
export const newWords = (): string[] =>
  [...randomBytes(WORD_COUNT)].map((byte) => WORDS[byte])

export type ReadWords = { words: string[] } | { problem: string }

/** Reads typed or pasted words. Numbers, commas and capitals do not matter. */
export function readWords(text: string): ReadWords {
  const words = text
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
  const strange = words.filter((word) => !WORDS.includes(word)).length
  // Never repeat the words here. They could be the key to a real wallet.
  if (strange > 0) {
    return {
      problem: `${strange === 1 ? 'one of those is not a koda word' : 'those are not koda words'}. never type the seed phrase of a wallet here, or on any website.`,
    }
  }
  if (words.length !== WORD_COUNT) {
    return { problem: `that is ${words.length} words. you need all ${WORD_COUNT}.` }
  }
  return { words }
}

export const cleanUsername = (text: string) => text.trim().toLowerCase()

/** Why a username does not work, or null. */
export function checkUsername(text: string): string | null {
  return /^[a-z0-9_-]{3,20}$/.test(cleanUsername(text))
    ? null
    : 'use 3 to 20 letters, numbers, - or _.'
}
