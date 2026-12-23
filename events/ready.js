import {Events} from "discord.js";

import {init247Service} from "../services/voice247Service.js";

export default {
  name: Events.ClientReady,
  once: true,

  execute(client) {
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`KaiWorks is online!`);
    console.log(`Bot: ${client.user.tag}`);
    console.log(`ID: ${client.user.id}`);
    console.log(`Servers: ${client.guilds.cache.size}`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);

    // Rejoin voice channel untuk mode 24/7 setelah restart.
    init247Service(client).catch((error) => {
      console.error("[KaiWorks 24/7] Init error:", error);
    });
  },
};
