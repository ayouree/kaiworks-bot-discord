const apiKey = process.env.HMS_API_KEY;

const baseUrl = (process.env.HMS_BASE_URL || "https://100milionseek.top/v1").replace(/\/+$/, "");

const model = process.env.HMS_MODEL || "deepseek-v4.1-flash-free";

if (!apiKey) {
  throw new Error("HMS_API_KEY belum dikonfigurasi di .env");
}

/*
 * ============================================================
 * 100MILIONSEEK (OpenAI-compatible) CHAT COMPLETION
 * ============================================================
 */

async function chatCompletion(messages, {jsonMode = true} = {}) {
  const body = {
    model,
    stream: false,
    messages,
  };

  if (jsonMode) {
    body.response_format = {type: "json_object"};
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });

  if (!response.ok) {
    const errorText = await response.text();

    const error = new Error(`AI API error (${response.status}): ${errorText}`);

    error.status = response.status;

    throw error;
  }

  const data = await response.json();

  const content = data?.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("AI tidak menghasilkan konten.");
  }

  return content;
}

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

JSON SCHEMA:
${JSON.stringify(blueprintSchema, null, 2)}

Generate a useful Discord server blueprint based on
the user's request.
`;

  const messages = [
    {
      role: "system",
      content:
        "You are KaiWorks Blueprint Generator. " +
        "Always answer with a single valid JSON object only, " +
        "without markdown fences or any other text.",
    },
    {
      role: "user",
      content: prompt,
    },
  ];

  let text;

  try {
    text = await chatCompletion(messages);
  } catch (error) {
    // Some providers/models reject response_format; retry once without it.
    if (error.status !== 400) {
      throw error;
    }

    text = await chatCompletion(messages, {jsonMode: false});
  }

  let blueprint;

  try {
    blueprint = JSON.parse(stripCodeFence(text));
  } catch (error) {
    console.error("[KaiWorks AI] Invalid JSON from AI:", text);

    throw new Error("AI menghasilkan JSON yang tidak valid.");
  }

  return blueprint;
}

function stripCodeFence(text) {
  const trimmed = text.trim();

  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);

  return match ? match[1] : trimmed;
}
