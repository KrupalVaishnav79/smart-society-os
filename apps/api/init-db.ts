import mongoose from "mongoose";
import { connect } from "./store.ts";
import { diagnose } from "./startup.ts";

const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.error("Set MONGODB_URI before initializing MongoDB.");
  process.exitCode = 1;
} else {
  try {
    const db = await connect(uri);
    await db.ready();
    console.log("Ready: trishank_smart_living_360.societyentries and indexes.");
  } catch (err) {
    console.error(diagnose(err));
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
