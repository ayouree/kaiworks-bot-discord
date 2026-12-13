import {ChannelType} from "discord.js";

export async function createCategory(guild, categoryData) {
  const categoryName = categoryData.name.trim();

  if (!categoryName) {
    throw new Error("Nama category tidak boleh kosong.");
  }

  // Cek apakah category dengan nama yang sama sudah ada
  const existingCategory = guild.channels.cache.find(
    (channel) =>
      channel.type === ChannelType.GuildCategory &&
      channel.name.toLowerCase() === categoryName.toLowerCase()
  );

  if (existingCategory) {
    return {
      channel: existingCategory,
      created: false,
    };
  }

  const category = await guild.channels.create({
    name: categoryName,
    type: ChannelType.GuildCategory,
  });

  return {
    channel: category,
    created: true,
  };
}
