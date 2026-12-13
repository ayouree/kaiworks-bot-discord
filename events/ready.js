import {Events} from "discord.js";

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
  },
};
