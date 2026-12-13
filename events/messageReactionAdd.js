import {Events} from "discord.js";
import {handleSingleRoleReaction} from "../services/selfRoleReactionService.js";

export default {
  name: Events.MessageReactionAdd,
  once: false,

  async execute(reaction, user) {
    await handleSingleRoleReaction(reaction, user, "add");
  },
};
