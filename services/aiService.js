import {GoogleGenAI} from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";

if (!apiKey) {
  throw new Error("GEMINI_API_KEY belum dikonfigurasi di .env");
}

const ai = new GoogleGenAI({
  apiKey,
});

/*
 * ============================================================
 * BLUEPRINT JSON SCHEMA
 * ============================================================
 */

const blueprintSchema = {
  type: "object",

  properties: {
    version: {
      type: "integer",
    },

    server: {
      type: "object",

      properties: {
        name: {
          type: "string",
        },
      },

      required: ["name"],
    },

    roles: {
      type: "array",

      items: {
        type: "object",

        properties: {
          name: {
            type: "string",
          },

          color: {
            type: "string",
          },

          permissions: {
            type: "array",

            items: {
              type: "string",
            },
          },

          hoist: {
            type: "boolean",
          },

          mentionable: {
            type: "boolean",
          },
        },

        required: ["name", "color", "permissions", "hoist", "mentionable"],
      },
    },

    categories: {
      type: "array",

      items: {
        type: "object",

        properties: {
          name: {
            type: "string",
          },

          channels: {
            type: "array",

            items: {
              type: "object",

              properties: {
                name: {
                  type: "string",
                },

                type: {
                  type: "string",
                },

                permissions: {
                  type: "array",

                  items: {
                    type: "object",

                    properties: {
                      role: {
                        type: "string",
                      },

                      allow: {
                        type: "array",

                        items: {
                          type: "string",
                        },
                      },

                      deny: {
                        type: "array",

                        items: {
                          type: "string",
                        },
                      },
                    },

                    required: ["role", "allow", "deny"],
                  },
                },
              },

              required: ["name", "type"],
            },
          },
        },

        required: ["name", "channels"],
      },
    },
  },

  required: ["version", "server", "roles", "categories"],
};

/*
 * ============================================================
 * GENERATE BLUEPRINT
 * ============================================================
 */

export async function generateBlueprint({serverType, serverName, description}) {
  if (!serverType) {
    throw new Error("serverType wajib diisi.");
  }

  if (!serverName) {
    throw new Error("serverName wajib diisi.");
  }

  if (!description) {
    throw new Error("description wajib diisi.");
  }

  const prompt = `
You are KaiWorks Blueprint Generator.

Your job is to design a Discord server blueprint.

The blueprint will be processed automatically by a
Discord server builder.

USER REQUEST:

Server Type:
${serverType}

Server Name:
${serverName}

Description:
${description}


IMPORTANT RULES:

1. Return ONLY a blueprint matching the provided JSON schema.

2. The blueprint version MUST be 1.

3. Create practical Discord roles.

4. Create practical categories and channels.

5. Supported channel types are ONLY:
   - text
   - voice

6. Role names referenced inside channel permissions
   MUST exist in the roles array.

7. Do NOT create the @everyone role.

8. Do NOT invent unsupported Discord permissions.

9. Use valid hexadecimal colors such as #5865F2.

10. Keep the server structure reasonable and organized.

11. Do not create excessive roles or channels.

12. Administrator permission should only be used when
    genuinely necessary.

13. Channel permissions should be used for private
    staff/moderation areas when appropriate.

14. The output is intended to be consumed directly
    by KaiWorks.

Generate a useful Discord server blueprint based on
the user's request.
`;

  const response = await ai.models.generateContent({
    model,

    contents: prompt,

    config: {
      responseMimeType: "application/json",

      responseSchema: blueprintSchema,
    },
  });

  if (!response.text) {
    throw new Error("Gemini tidak menghasilkan blueprint.");
  }

  let blueprint;

  try {
    blueprint = JSON.parse(response.text);
  } catch (error) {
    console.error("[KaiWorks AI] Invalid JSON from Gemini:", response.text);

    throw new Error("Gemini menghasilkan JSON yang tidak valid.");
  }

  return blueprint;
}
