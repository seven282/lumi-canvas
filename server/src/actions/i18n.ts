// English glossary delivery (review17 #570): the packed
// zh->en dictionary (~85KB) lives server-side so the first
// client bundle no longer carries it for the default Chinese
// UI. The client fetches it once when English is selected.
import { defineAction, z } from "@hatch/space-sdk";
import { GLOSSARY_A } from "../i18n-glossary";
import { GLOSSARY_B } from "../i18n-glossary2";
import { GLOSSARY_C } from "../i18n-glossary3";
import { GLOSSARY_D } from "../i18n-glossary4";
import { GLOSSARY_E } from "../i18n-glossary5";
import { GLOSSARY_F } from "../i18n-glossary6";

export const i18nActions = {
  getGlossary: defineAction({
    description: "Fetch the English UI glossary, loaded once when switching to English.",
    request: z.object({}),
    response: z.object({ packed: z.array(z.string()) }),
    async handler() {
      return {
        packed: [GLOSSARY_A, GLOSSARY_B, GLOSSARY_C, GLOSSARY_D, GLOSSARY_E, GLOSSARY_F],
      };
    },
  }),
};
