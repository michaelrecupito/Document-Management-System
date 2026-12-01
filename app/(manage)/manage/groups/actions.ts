"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionState } from "@/lib/action-state";
import { checkAccess } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

const NOT_ADMIN = "Only an Admin can manage groups.";

const groupSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(120),
  description: z.string().trim().max(1000),
});

export async function createGroup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await checkAccess("admin"))) return fail(NOT_ADMIN);
  const parsed = groupSchema.safeParse({ name: formData.get("name"), description: formData.get("description") ?? "" });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid group.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("groups")
    .insert({ name: parsed.data.name, description: parsed.data.description || null });
  if (error) return fail(error.code === "23505" ? "A group with that name already exists." : "Could not create the group.");
  revalidatePath("/manage/groups");
  return ok(`Group "${parsed.data.name}" created.`);
}

const updateSchema = groupSchema.extend({ groupId: z.uuid(), isActive: z.boolean() });

export async function updateGroup(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await checkAccess("admin"))) return fail(NOT_ADMIN);
  const parsed = updateSchema.safeParse({
    groupId: formData.get("groupId"),
    name: formData.get("name"),
    description: formData.get("description") ?? "",
    isActive: formData.get("isActive") === "on",
  });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid group.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("groups")
    .update({ name: parsed.data.name, description: parsed.data.description || null, is_active: parsed.data.isActive })
    .eq("id", parsed.data.groupId)
    .select("id");
  if (error) return fail(error.code === "23505" ? "A group with that name already exists." : "Could not save the group.");
  if (!data?.length) return fail("Group not found.");
  revalidatePath("/manage/groups");
  revalidatePath(`/manage/groups/${parsed.data.groupId}`);
  return ok("Group saved.");
}

export async function setGroupMembers(_prev: ActionState, formData: FormData): Promise<ActionState> {
  if (!(await checkAccess("admin"))) return fail(NOT_ADMIN);
  const groupId = z.uuid().safeParse(formData.get("groupId"));
  const userIds = z.array(z.uuid()).max(1000).safeParse(formData.getAll("userIds").map(String));
  if (!groupId.success || !userIds.success) return fail("Invalid members.");

  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_group_members", { p_group_id: groupId.data, p_user_ids: userIds.data });
  if (error) return fail("Could not update members.");
  revalidatePath("/manage/groups");
  revalidatePath(`/manage/groups/${groupId.data}`);
  return ok("Members updated.");
}
