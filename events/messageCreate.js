import {Events} from "discord.js";
import {enqueueTTSMessage} from "../services/ttsService.js";
import {
  isFishingPanelMessage,
  scheduleFishingPanelRefresh,
} from "../services/fishingPanelService.js";

export default {
  name: Events.MessageCreate,
  once: false,

  execute(message) {
    enqueueTTSMessage(message);

    // Panel sticky fishing turun ke bawah setiap ada pesan baru,
    // termasuk pesan publik dari bot lain, kecuali panel itu sendiri.
    if (message.inGuild() && !isFishingPanelMessage(message)) {
      scheduleFishingPanelRefresh(message.client, message.channelId);
    }
  },
};
