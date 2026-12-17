import {Events} from "discord.js";
import {enqueueTTSMessage} from "../services/ttsService.js";

export default {
  name: Events.MessageCreate,
  once: false,

  execute(message) {
    enqueueTTSMessage(message);
  },
};
