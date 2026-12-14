
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "addresses": {
                  Row: {
                    "city": string,"created_at": string,"ext_number": string,"id": string,"int_number": string | null,"is_default": boolean,"label": string,"neighborhood": string,"profile_id": string,"references": string | null,"state": string,"street": string,"updated_at": string,"zip": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"ext_number": string,"id"?: string,"int_number"?: string | null,"is_default"?: boolean,"label"?: string,"neighborhood": string,"profile_id": string,"references"?: string | null,"state": string,"street": string,"updated_at"?: string,"zip": string
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"ext_number"?: string,"id"?: string,"int_number"?: string | null,"is_default"?: boolean,"label"?: string,"neighborhood"?: string,"profile_id"?: string,"references"?: string | null,"state"?: string,"street"?: string,"updated_at"?: string,"zip"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "addresses_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"diff": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": number,"ip": unknown
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"diff"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: never,"ip"?: unknown
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"diff"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: never,"ip"?: unknown
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blog_categories": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"description": string,"id": string,"is_visible": boolean,"name": string,"slug": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_visible"?: boolean,"name": string,"slug": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_visible"?: boolean,"name"?: string,"slug"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"blog_posts": {
                  Row: {
                    "archived_at": string | null,"author_id": string | null,"body": string,"category_id": string,"cover_path": string | null,"created_at": string,"excerpt": string,"id": string,"published_at": string | null,"slug": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"author_id"?: string | null,"body"?: string,"category_id": string,"cover_path"?: string | null,"created_at"?: string,"excerpt"?: string,"id"?: string,"published_at"?: string | null,"slug": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"author_id"?: string | null,"body"?: string,"category_id"?: string,"cover_path"?: string | null,"created_at"?: string,"excerpt"?: string,"id"?: string,"published_at"?: string | null,"slug"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blog_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "blog_posts_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "blog_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"cart_items": {
                  Row: {
                    "cart_id": string,"created_at": string,"id": string,"params": NonNullable<Json>,"params_hash": string | null,"preview_png_path": string | null,"qty": number,"unit_price_cents": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cart_id": string,"created_at"?: string,"id"?: string,"params"?: NonNullable<Json>,"params_hash"?: never,"preview_png_path"?: string | null,"qty": number,"unit_price_cents": number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "cart_id"?: string,"created_at"?: string,"id"?: string,"params"?: NonNullable<Json>,"params_hash"?: never,"preview_png_path"?: string | null,"qty"?: number,"unit_price_cents"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"carts": {
                  Row: {
                    "created_at": string,"id": string,"profile_id": string | null,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"profile_id"?: string | null,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"profile_id"?: string | null,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "carts_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"slug": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"slug": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"slug"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"collections": {
                  Row: {
                    "created_at": string,"description": string,"ends_at": string | null,"hero_image": string | null,"id": string,"is_visible": boolean,"name": string,"priority": number,"slug": string,"starts_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"ends_at"?: string | null,"hero_image"?: string | null,"id"?: string,"is_visible"?: boolean,"name": string,"priority"?: number,"slug": string,"starts_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"ends_at"?: string | null,"hero_image"?: string | null,"id"?: string,"is_visible"?: boolean,"name"?: string,"priority"?: number,"slug"?: string,"starts_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"filaments": {
                  Row: {
                    "archived_at": string | null,"brand": string,"color_hex": string,"color_name": string,"cost_per_kg_cents": number,"created_at": string,"density_g_cm3": number,"diameter_mm": number,"id": string,"is_available_for_customers": boolean,"material": Database["public"]['Enums']["filament_material"],"min_grams": number,"name": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"brand"?: string,"color_hex": string,"color_name": string,"cost_per_kg_cents"?: number,"created_at"?: string,"density_g_cm3"?: number,"diameter_mm"?: number,"id"?: string,"is_available_for_customers"?: boolean,"material"?: Database["public"]['Enums']["filament_material"],"min_grams"?: number,"name"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"brand"?: string,"color_hex"?: string,"color_name"?: string,"cost_per_kg_cents"?: number,"created_at"?: string,"density_g_cm3"?: number,"diameter_mm"?: number,"id"?: string,"is_available_for_customers"?: boolean,"material"?: Database["public"]['Enums']["filament_material"],"min_grams"?: number,"name"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory_movements": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"grams": number,"id": number,"kind": Database["public"]['Enums']["movement_kind"],"note": string,"order_id": string | null,"qty": number,"ref_id": string | null,"reserved_qty": number,"spool_id": string | null,"stock_item_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"grams"?: number,"id"?: never,"kind": Database["public"]['Enums']["movement_kind"],"note"?: string,"order_id"?: string | null,"qty"?: number,"ref_id"?: string | null,"reserved_qty"?: number,"spool_id"?: string | null,"stock_item_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"grams"?: number,"id"?: never,"kind"?: Database["public"]['Enums']["movement_kind"],"note"?: string,"order_id"?: string | null,"qty"?: number,"ref_id"?: string | null,"reserved_qty"?: number,"spool_id"?: string | null,"stock_item_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_spool_id_fkey"
      columns: ["spool_id"]
isOneToOne: false
      referencedRelation: "spools"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_stock_item_id_fkey"
      columns: ["stock_item_id"]
isOneToOne: false
      referencedRelation: "stock_items"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"created_by": string | null,"error": string | null,"finished_at": string | null,"heartbeat_at": string | null,"id": string,"locked_at": string | null,"locked_by": string | null,"max_attempts": number,"message": string,"model_id": string | null,"model_version_id": string | null,"order_item_id": string | null,"payload": NonNullable<Json>,"priority": number,"progress": number,"result": Json | null,"run_after": string,"status": Database["public"]['Enums']["job_status"],"timeout_seconds": number,"type": Database["public"]['Enums']["job_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"finished_at"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"locked_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"message"?: string,"model_id"?: string | null,"model_version_id"?: string | null,"order_item_id"?: string | null,"payload"?: NonNullable<Json>,"priority"?: number,"progress"?: number,"result"?: Json | null,"run_after"?: string,"status"?: Database["public"]['Enums']["job_status"],"timeout_seconds"?: number,"type": Database["public"]['Enums']["job_type"],"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"created_by"?: string | null,"error"?: string | null,"finished_at"?: string | null,"heartbeat_at"?: string | null,"id"?: string,"locked_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"message"?: string,"model_id"?: string | null,"model_version_id"?: string | null,"order_item_id"?: string | null,"payload"?: NonNullable<Json>,"priority"?: number,"progress"?: number,"result"?: Json | null,"run_after"?: string,"status"?: Database["public"]['Enums']["job_status"],"timeout_seconds"?: number,"type"?: Database["public"]['Enums']["job_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_model_id_fkey"
      columns: ["model_id"]
isOneToOne: false
      referencedRelation: "models"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_model_version_id_fkey"
      columns: ["model_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_messages": {
                  Row: {
                    "content": NonNullable<Json>,"cost_usd": number,"created_at": string,"draft_id": string | null,"id": string,"input_tokens": number,"output_tokens": number,"role": string,"thread_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"cost_usd"?: number,"created_at"?: string,"draft_id"?: string | null,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"role": string,"thread_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"cost_usd"?: number,"created_at"?: string,"draft_id"?: string | null,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"role"?: string,"thread_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_messages_draft_id_fkey"
      columns: ["draft_id"]
isOneToOne: false
      referencedRelation: "model_drafts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_messages_thread_id_fkey"
      columns: ["thread_id"]
isOneToOne: false
      referencedRelation: "lab_threads"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_threads": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"model_id": string,"model_name": string,"provider": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"model_id": string,"model_name"?: string,"provider"?: string,"title"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"model_id"?: string,"model_name"?: string,"provider"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_threads_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_threads_model_id_fkey"
      columns: ["model_id"]
isOneToOne: false
      referencedRelation: "models"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "attachment_path": string | null,"contact": string,"created_at": string,"description": string,"id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_path"?: string | null,"contact": string,"created_at"?: string,"description": string,"id"?: string,"status"?: string
                  }
                  Update: {
                    "attachment_path"?: string | null,"contact"?: string,"created_at"?: string,"description"?: string,"id"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"model_drafts": {
                  Row: {
                    "accepted_version_id": string | null,"base_version_id": string,"bbox_mm": Json | null,"created_at": string,"created_by": string | null,"id": string,"is_manifold": boolean | null,"job_id": string | null,"model_id": string,"operations": NonNullable<Json>,"output_3mf_path": string | null,"params": NonNullable<Json>,"preview_glb_path": string | null,"render_png_path": string | null,"status": string,"updated_at": string,"warnings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_version_id"?: string | null,"base_version_id": string,"bbox_mm"?: Json | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_manifold"?: boolean | null,"job_id"?: string | null,"model_id": string,"operations"?: NonNullable<Json>,"output_3mf_path"?: string | null,"params"?: NonNullable<Json>,"preview_glb_path"?: string | null,"render_png_path"?: string | null,"status"?: string,"updated_at"?: string,"warnings"?: NonNullable<Json>
                  }
                  Update: {
                    "accepted_version_id"?: string | null,"base_version_id"?: string,"bbox_mm"?: Json | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_manifold"?: boolean | null,"job_id"?: string | null,"model_id"?: string,"operations"?: NonNullable<Json>,"output_3mf_path"?: string | null,"params"?: NonNullable<Json>,"preview_glb_path"?: string | null,"render_png_path"?: string | null,"status"?: string,"updated_at"?: string,"warnings"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "model_drafts_accepted_version_id_fkey"
      columns: ["accepted_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_drafts_base_version_id_fkey"
      columns: ["base_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_drafts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_drafts_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_drafts_model_id_fkey"
      columns: ["model_id"]
isOneToOne: false
      referencedRelation: "models"
      referencedColumns: ["id"]
    }
                  ]
                },"model_versions": {
                  Row: {
                    "bbox_mm": Json | null,"change_summary": string,"created_at": string,"created_by": string | null,"id": string,"is_manifold": boolean | null,"manifest": NonNullable<Json>,"model_id": string,"output_3mf_path": string | null,"parent_version_id": string | null,"preview_glb_path": string | null,"render_png_path": string | null,"source_path": string | null,"triangle_count": number | null,"version": number,"volume_mm3": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bbox_mm"?: Json | null,"change_summary"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_manifold"?: boolean | null,"manifest"?: NonNullable<Json>,"model_id": string,"output_3mf_path"?: string | null,"parent_version_id"?: string | null,"preview_glb_path"?: string | null,"render_png_path"?: string | null,"source_path"?: string | null,"triangle_count"?: number | null,"version": number,"volume_mm3"?: number | null
                  }
                  Update: {
                    "bbox_mm"?: Json | null,"change_summary"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_manifold"?: boolean | null,"manifest"?: NonNullable<Json>,"model_id"?: string,"output_3mf_path"?: string | null,"parent_version_id"?: string | null,"preview_glb_path"?: string | null,"render_png_path"?: string | null,"source_path"?: string | null,"triangle_count"?: number | null,"version"?: number,"volume_mm3"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "model_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_versions_model_id_fkey"
      columns: ["model_id"]
isOneToOne: false
      referencedRelation: "models"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "model_versions_parent_version_id_fkey"
      columns: ["parent_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"models": {
                  Row: {
                    "archived_at": string | null,"attribution_text": string | null,"author": string | null,"created_at": string,"has_third_party_ip": boolean,"id": string,"license": Database["public"]['Enums']["model_license"],"license_cost_cents": number,"license_name": string | null,"license_url": string | null,"name": string,"slug": string,"source_type": Database["public"]['Enums']["model_source"],"source_url": string | null,"tags": (string)[],"thumbnail_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"attribution_text"?: string | null,"author"?: string | null,"created_at"?: string,"has_third_party_ip"?: boolean,"id"?: string,"license"?: Database["public"]['Enums']["model_license"],"license_cost_cents"?: number,"license_name"?: string | null,"license_url"?: string | null,"name": string,"slug": string,"source_type": Database["public"]['Enums']["model_source"],"source_url"?: string | null,"tags"?: (string)[],"thumbnail_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"attribution_text"?: string | null,"author"?: string | null,"created_at"?: string,"has_third_party_ip"?: boolean,"id"?: string,"license"?: Database["public"]['Enums']["model_license"],"license_cost_cents"?: number,"license_name"?: string | null,"license_url"?: string | null,"name"?: string,"slug"?: string,"source_type"?: Database["public"]['Enums']["model_source"],"source_url"?: string | null,"tags"?: (string)[],"thumbnail_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notification_log": {
                  Row: {
                    "audience": string,"channel": string,"created_at": string,"dedupe_key": string | null,"error": string | null,"event": string,"id": string,"order_id": string | null,"payload": NonNullable<Json>,"provider_message_id": string | null,"recipient": string,"status": string,"template": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"channel": string,"created_at"?: string,"dedupe_key"?: string | null,"error"?: string | null,"event": string,"id"?: string,"order_id"?: string | null,"payload"?: NonNullable<Json>,"provider_message_id"?: string | null,"recipient": string,"status": string,"template"?: string | null
                  }
                  Update: {
                    "audience"?: string,"channel"?: string,"created_at"?: string,"dedupe_key"?: string | null,"error"?: string | null,"event"?: string,"id"?: string,"order_id"?: string | null,"payload"?: NonNullable<Json>,"provider_message_id"?: string | null,"recipient"?: string,"status"?: string,"template"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_log_order_fk"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_optins": {
                  Row: {
                    "channel": string,"consent_text": string,"id": string,"opted_in_at": string,"order_id": string | null,"phone": string,"profile_id": string | null,"revoked_at": string | null,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "channel"?: string,"consent_text": string,"id"?: string,"opted_in_at"?: string,"order_id"?: string | null,"phone": string,"profile_id"?: string | null,"revoked_at"?: string | null,"source"?: string
                  }
                  Update: {
                    "channel"?: string,"consent_text"?: string,"id"?: string,"opted_in_at"?: string,"order_id"?: string | null,"phone"?: string,"profile_id"?: string | null,"revoked_at"?: string | null,"source"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_optins_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"order_events": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_status": Database["public"]['Enums']["order_status"] | null,"id": number,"is_internal": boolean,"kind": string,"message": string,"order_id": string,"to_status": Database["public"]['Enums']["order_status"] | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"is_internal"?: boolean,"kind": string,"message"?: string,"order_id": string,"to_status"?: Database["public"]['Enums']["order_status"] | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"is_internal"?: boolean,"kind"?: string,"message"?: string,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"] | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_events_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_item_costs": {
                  Row: {
                    "computed_at": string,"order_item_id": string,"source": string,"unit_cost_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "computed_at"?: string,"order_item_id": string,"source"?: string,"unit_cost_cents": number
                  }
                  Update: {
                    "computed_at"?: string,"order_item_id"?: string,"source"?: string,"unit_cost_cents"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_item_costs_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: true
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    }
                  ]
                },"order_items": {
                  Row: {
                    "created_at": string,"final_3mf_path": string | null,"fulfillment": Database["public"]['Enums']["item_fulfillment"],"id": string,"model_version_id": string | null,"order_id": string,"params": NonNullable<Json>,"preview_path": string | null,"product_name": string,"qty": number,"reserved_qty": number,"sku": string,"slice_result_id": string | null,"stock_item_id": string | null,"unit_price_cents": number,"variant_id": string | null,"variant_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"final_3mf_path"?: string | null,"fulfillment"?: Database["public"]['Enums']["item_fulfillment"],"id"?: string,"model_version_id"?: string | null,"order_id": string,"params"?: NonNullable<Json>,"preview_path"?: string | null,"product_name": string,"qty": number,"reserved_qty"?: number,"sku"?: string,"slice_result_id"?: string | null,"stock_item_id"?: string | null,"unit_price_cents": number,"variant_id"?: string | null,"variant_name"?: string
                  }
                  Update: {
                    "created_at"?: string,"final_3mf_path"?: string | null,"fulfillment"?: Database["public"]['Enums']["item_fulfillment"],"id"?: string,"model_version_id"?: string | null,"order_id"?: string,"params"?: NonNullable<Json>,"preview_path"?: string | null,"product_name"?: string,"qty"?: number,"reserved_qty"?: number,"sku"?: string,"slice_result_id"?: string | null,"stock_item_id"?: string | null,"unit_price_cents"?: number,"variant_id"?: string | null,"variant_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_model_version_id_fkey"
      columns: ["model_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_slice_result_id_fkey"
      columns: ["slice_result_id"]
isOneToOne: false
      referencedRelation: "slice_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_stock_item_id_fkey"
      columns: ["stock_item_id"]
isOneToOne: false
      referencedRelation: "stock_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "channel": Database["public"]['Enums']["sales_channel"],"contact_name": string,"created_at": string,"created_by": string | null,"discount_cents": number,"expires_at": string | null,"guest_email": string | null,"guest_phone": string | null,"id": string,"internal_notes": string,"needs_review": boolean,"notes": string,"number": string,"paid_at": string | null,"payment_method": string,"profile_id": string | null,"public_token": string,"review_reason": string | null,"shipping_address": Json | null,"shipping_cents": number,"shipping_method": Database["public"]['Enums']["shipping_method"],"shipping_zone": string | null,"status": Database["public"]['Enums']["order_status"],"subtotal_cents": number,"total_cents": number,"tracking_code": string | null,"updated_at": string,"order_on_paid": undefined | null
                  }
                  ComputedFields: "order_on_paid"
                  Insert: {
                    "channel"?: Database["public"]['Enums']["sales_channel"],"contact_name"?: string,"created_at"?: string,"created_by"?: string | null,"discount_cents"?: number,"expires_at"?: string | null,"guest_email"?: string | null,"guest_phone"?: string | null,"id"?: string,"internal_notes"?: string,"needs_review"?: boolean,"notes"?: string,"number"?: string,"paid_at"?: string | null,"payment_method"?: string,"profile_id"?: string | null,"public_token"?: string,"review_reason"?: string | null,"shipping_address"?: Json | null,"shipping_cents"?: number,"shipping_method"?: Database["public"]['Enums']["shipping_method"],"shipping_zone"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_cents": number,"total_cents": number,"tracking_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "channel"?: Database["public"]['Enums']["sales_channel"],"contact_name"?: string,"created_at"?: string,"created_by"?: string | null,"discount_cents"?: number,"expires_at"?: string | null,"guest_email"?: string | null,"guest_phone"?: string | null,"id"?: string,"internal_notes"?: string,"needs_review"?: boolean,"notes"?: string,"number"?: string,"paid_at"?: string | null,"payment_method"?: string,"profile_id"?: string | null,"public_token"?: string,"review_reason"?: string | null,"shipping_address"?: Json | null,"shipping_cents"?: number,"shipping_method"?: Database["public"]['Enums']["shipping_method"],"shipping_zone"?: string | null,"status"?: Database["public"]['Enums']["order_status"],"subtotal_cents"?: number,"total_cents"?: number,"tracking_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"created_at": string,"expires_at": string | null,"id": string,"method": string,"note": string,"order_id": string,"proof_path": string | null,"provider": Database["public"]['Enums']["payment_provider"],"provider_order_id": string | null,"provider_payment_id": string | null,"raw": NonNullable<Json>,"recorded_by": string | null,"reference": string | null,"status": Database["public"]['Enums']["payment_status"],"status_detail": string,"ticket_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"method"?: string,"note"?: string,"order_id": string,"proof_path"?: string | null,"provider": Database["public"]['Enums']["payment_provider"],"provider_order_id"?: string | null,"provider_payment_id"?: string | null,"raw"?: NonNullable<Json>,"recorded_by"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"status_detail"?: string,"ticket_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"expires_at"?: string | null,"id"?: string,"method"?: string,"note"?: string,"order_id"?: string,"proof_path"?: string | null,"provider"?: Database["public"]['Enums']["payment_provider"],"provider_order_id"?: string | null,"provider_payment_id"?: string | null,"raw"?: NonNullable<Json>,"recorded_by"?: string | null,"reference"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"status_detail"?: string,"ticket_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_recorded_by_fkey"
      columns: ["recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"print_jobs": {
                  Row: {
                    "colors": NonNullable<Json>,"created_at": string,"created_by": string | null,"estimated_seconds": number | null,"failure_reason": string | null,"finished_at": string | null,"grams_used": number,"id": string,"model_version_id": string | null,"notes": string,"order_id": string | null,"order_item_id": string | null,"priority": number,"qty": number,"slice_result_id": string | null,"spools_used": NonNullable<Json>,"started_at": string | null,"status": Database["public"]['Enums']["print_job_status"],"stock_item_id": string | null,"title": string,"updated_at": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "colors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"estimated_seconds"?: number | null,"failure_reason"?: string | null,"finished_at"?: string | null,"grams_used"?: number,"id"?: string,"model_version_id"?: string | null,"notes"?: string,"order_id"?: string | null,"order_item_id"?: string | null,"priority"?: number,"qty"?: number,"slice_result_id"?: string | null,"spools_used"?: NonNullable<Json>,"started_at"?: string | null,"status"?: Database["public"]['Enums']["print_job_status"],"stock_item_id"?: string | null,"title"?: string,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Update: {
                    "colors"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"estimated_seconds"?: number | null,"failure_reason"?: string | null,"finished_at"?: string | null,"grams_used"?: number,"id"?: string,"model_version_id"?: string | null,"notes"?: string,"order_id"?: string | null,"order_item_id"?: string | null,"priority"?: number,"qty"?: number,"slice_result_id"?: string | null,"spools_used"?: NonNullable<Json>,"started_at"?: string | null,"status"?: Database["public"]['Enums']["print_job_status"],"stock_item_id"?: string | null,"title"?: string,"updated_at"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "print_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_model_version_id_fkey"
      columns: ["model_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_slice_result_id_fkey"
      columns: ["slice_result_id"]
isOneToOne: false
      referencedRelation: "slice_results"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_stock_item_id_fkey"
      columns: ["stock_item_id"]
isOneToOne: false
      referencedRelation: "stock_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "print_jobs_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"print_profiles": {
                  Row: {
                    "created_at": string,"filament": NonNullable<Json>,"id": string,"is_default": boolean,"layer_height_mm": number,"machine": NonNullable<Json>,"name": string,"nozzle_mm": number,"printer": string,"process": NonNullable<Json>,"slicer_version": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"filament"?: NonNullable<Json>,"id"?: string,"is_default"?: boolean,"layer_height_mm"?: number,"machine"?: NonNullable<Json>,"name": string,"nozzle_mm"?: number,"printer"?: string,"process"?: NonNullable<Json>,"slicer_version"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"filament"?: NonNullable<Json>,"id"?: string,"is_default"?: boolean,"layer_height_mm"?: number,"machine"?: NonNullable<Json>,"name"?: string,"nozzle_mm"?: number,"printer"?: string,"process"?: NonNullable<Json>,"slicer_version"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_collections": {
                  Row: {
                    "collection_id": string,"product_id": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"product_id": string,"sort"?: number
                  }
                  Update: {
                    "collection_id"?: string,"product_id"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_collections_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_collections_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["image_kind"],"mime_type": string | null,"order_id": string | null,"print_job_id": string | null,"product_id": string,"sort": number,"storage_path": string,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["image_kind"],"mime_type"?: string | null,"order_id"?: string | null,"print_job_id"?: string | null,"product_id": string,"sort"?: number,"storage_path": string,"variant_id"?: string | null
                  }
                  Update: {
                    "alt"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["image_kind"],"mime_type"?: string | null,"order_id"?: string | null,"print_job_id"?: string | null,"product_id"?: string,"sort"?: number,"storage_path"?: string,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_order_fk"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_print_job_fk"
      columns: ["print_job_id"]
isOneToOne: false
      referencedRelation: "print_jobs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_images_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "archived_at": string | null,"care": string,"category_id": string | null,"created_at": string,"description_md": string,"featured_sort": number,"fulfillment": Database["public"]['Enums']["fulfillment_kind"],"id": string,"is_featured": boolean,"is_visible_in_store": boolean,"lead_time_days": number,"materials": string,"name": string,"seo_description": string | null,"seo_title": string | null,"slug": string,"status": Database["public"]['Enums']["product_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"care"?: string,"category_id"?: string | null,"created_at"?: string,"description_md"?: string,"featured_sort"?: number,"fulfillment"?: Database["public"]['Enums']["fulfillment_kind"],"id"?: string,"is_featured"?: boolean,"is_visible_in_store"?: boolean,"lead_time_days"?: number,"materials"?: string,"name": string,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string
                  }
                  Update: {
                    "archived_at"?: string | null,"care"?: string,"category_id"?: string | null,"created_at"?: string,"description_md"?: string,"featured_sort"?: number,"fulfillment"?: Database["public"]['Enums']["fulfillment_kind"],"id"?: string,"is_featured"?: boolean,"is_visible_in_store"?: boolean,"lead_time_days"?: number,"materials"?: string,"name"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["product_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string | null,"full_name": string | null,"id": string,"is_active": boolean,"last_seen_at": string | null,"phone": string | null,"role": Database["public"]['Enums']["user_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id": string,"is_active"?: boolean,"last_seen_at"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"full_name"?: string | null,"id"?: string,"is_active"?: boolean,"last_seen_at"?: string | null,"phone"?: string | null,"role"?: Database["public"]['Enums']["user_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "key": string,"tokens": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"tokens": number,"updated_at"?: string
                  }
                  Update: {
                    "key"?: string,"tokens"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_content": {
                  Row: {
                    "draft": NonNullable<Json>,"is_visible": boolean,"published": NonNullable<Json>,"published_at": string | null,"section": string,"sort": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "draft"?: NonNullable<Json>,"is_visible"?: boolean,"published"?: NonNullable<Json>,"published_at"?: string | null,"section": string,"sort"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "draft"?: NonNullable<Json>,"is_visible"?: boolean,"published"?: NonNullable<Json>,"published_at"?: string | null,"section"?: string,"sort"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "site_content_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"slice_results": {
                  Row: {
                    "cache_key": string,"color_changes": number,"created_at": string,"draft_id": string | null,"filament_map": NonNullable<Json>,"grams_by_slot": NonNullable<Json>,"id": string,"model_grams": number,"model_version_id": string | null,"params_hash": string,"plates": number,"print_seconds": number,"profile_id": string,"purge_grams": number,"raw": NonNullable<Json>,"source": string,"total_grams": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cache_key": string,"color_changes"?: number,"created_at"?: string,"draft_id"?: string | null,"filament_map"?: NonNullable<Json>,"grams_by_slot"?: NonNullable<Json>,"id"?: string,"model_grams"?: number,"model_version_id"?: string | null,"params_hash"?: string,"plates"?: number,"print_seconds"?: number,"profile_id": string,"purge_grams"?: number,"raw"?: NonNullable<Json>,"source"?: string,"total_grams"?: number
                  }
                  Update: {
                    "cache_key"?: string,"color_changes"?: number,"created_at"?: string,"draft_id"?: string | null,"filament_map"?: NonNullable<Json>,"grams_by_slot"?: NonNullable<Json>,"id"?: string,"model_grams"?: number,"model_version_id"?: string | null,"params_hash"?: string,"plates"?: number,"print_seconds"?: number,"profile_id"?: string,"purge_grams"?: number,"raw"?: NonNullable<Json>,"source"?: string,"total_grams"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "slice_results_draft_id_fkey"
      columns: ["draft_id"]
isOneToOne: false
      referencedRelation: "model_drafts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "slice_results_model_version_id_fkey"
      columns: ["model_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "slice_results_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "print_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"spools": {
                  Row: {
                    "ams_slot": number | null,"created_at": string,"emptied_at": string | null,"filament_id": string,"id": string,"initial_g": number,"note": string,"opened_at": string | null,"purchase_cost_cents": number,"purchased_at": string,"remaining_g": number,"status": Database["public"]['Enums']["spool_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ams_slot"?: number | null,"created_at"?: string,"emptied_at"?: string | null,"filament_id": string,"id"?: string,"initial_g": number,"note"?: string,"opened_at"?: string | null,"purchase_cost_cents": number,"purchased_at"?: string,"remaining_g": number,"status"?: Database["public"]['Enums']["spool_status"],"updated_at"?: string
                  }
                  Update: {
                    "ams_slot"?: number | null,"created_at"?: string,"emptied_at"?: string | null,"filament_id"?: string,"id"?: string,"initial_g"?: number,"note"?: string,"opened_at"?: string | null,"purchase_cost_cents"?: number,"purchased_at"?: string,"remaining_g"?: number,"status"?: Database["public"]['Enums']["spool_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "spools_filament_id_fkey"
      columns: ["filament_id"]
isOneToOne: false
      referencedRelation: "filaments"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_items": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"location": string,"min_qty": number,"params": NonNullable<Json>,"params_hash": string | null,"qty_on_hand": number,"qty_reserved": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label"?: string,"location"?: string,"min_qty"?: number,"params"?: NonNullable<Json>,"params_hash"?: never,"qty_on_hand"?: number,"qty_reserved"?: number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"location"?: string,"min_qty"?: number,"params"?: NonNullable<Json>,"params_hash"?: never,"qty_on_hand"?: number,"qty_reserved"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "variants"
      referencedColumns: ["id"]
    }
                  ]
                },"variants": {
                  Row: {
                    "compare_at_cents": number | null,"created_at": string,"customizable": boolean,"default_params": NonNullable<Json>,"id": string,"is_active": boolean,"model_version_id": string | null,"name": string,"price_cents": number,"product_id": string,"sku": string,"slice_result_id": string | null,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "compare_at_cents"?: number | null,"created_at"?: string,"customizable"?: boolean,"default_params"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"model_version_id"?: string | null,"name": string,"price_cents": number,"product_id": string,"sku": string,"slice_result_id"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "compare_at_cents"?: number | null,"created_at"?: string,"customizable"?: boolean,"default_params"?: NonNullable<Json>,"id"?: string,"is_active"?: boolean,"model_version_id"?: string | null,"name"?: string,"price_cents"?: number,"product_id"?: string,"sku"?: string,"slice_result_id"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "variants_model_version_id_fkey"
      columns: ["model_version_id"]
isOneToOne: false
      referencedRelation: "model_versions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "variants_slice_result_fk"
      columns: ["slice_result_id"]
isOneToOne: false
      referencedRelation: "slice_results"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "error": string | null,"event_key": string,"id": number,"payload": NonNullable<Json>,"processed_at": string | null,"provider": string,"received_at": string,"topic": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"event_key": string,"id"?: never,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider": string,"received_at"?: string,"topic"?: string
                  }
                  Update: {
                    "error"?: string | null,"event_key"?: string,"id"?: never,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"topic"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "inventory_reconciliation": {
                  Row: {
                    "balance": number | null,"difference": number | null,"id": string | null,"kind": string | null,"ledger": number | null,"ledger_reserved": number | null,"name": string | null,"reserved": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "adjust_stock":
{ Args: { "p_delta": number,"p_kind"?: Database["public"]['Enums']["movement_kind"],"p_note": string,"p_ref"?: string,"p_stock_item_id": string }; Returns: {
              "created_at": string,
"id": string,
"label": string,
"location": string,
"min_qty": number,
"params": NonNullable<Json>,
"params_hash": string | null,
"qty_on_hand": number,
"qty_reserved": number,
"updated_at": string,
"variant_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "stock_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"anonymize_account":
{ Args: { "target": string }; Returns: undefined
                           },
"apply_default_manifests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"auth_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"can_see_order":
{ Args: { "target": string }; Returns: boolean
                           },
"claim_job":
{ Args: { "job_types"?: (Database["public"]['Enums']["job_type"])[],"worker_id": string }; Returns: {
              "attempts": number,
"created_at": string,
"created_by": string | null,
"error": string | null,
"finished_at": string | null,
"heartbeat_at": string | null,
"id": string,
"locked_at": string | null,
"locked_by": string | null,
"max_attempts": number,
"message": string,
"model_id": string | null,
"model_version_id": string | null,
"order_item_id": string | null,
"payload": NonNullable<Json>,
"priority": number,
"progress": number,
"result": Json | null,
"run_after": string,
"status": Database["public"]['Enums']["job_status"],
"timeout_seconds": number,
"type": Database["public"]['Enums']["job_type"],
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"commit_stock_sale":
{ Args: { "p_note"?: string,"p_order_id"?: string,"p_qty": number,"p_stock_item_id": string }; Returns: {
              "created_at": string,
"id": string,
"label": string,
"location": string,
"min_qty": number,
"params": NonNullable<Json>,
"params_hash": string | null,
"qty_on_hand": number,
"qty_reserved": number,
"updated_at": string,
"variant_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "stock_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"complete_job":
{ Args: { "job_id": string,"job_result": Json,"worker_id": string }; Returns: boolean
                           },
"consume_filament":
{ Args: { "p_grams": number,"p_note"?: string,"p_order_id"?: string,"p_reason"?: Database["public"]['Enums']["movement_kind"],"p_ref"?: string,"p_spool_id": string }; Returns: {
              "ams_slot": number | null,
"created_at": string,
"emptied_at": string | null,
"filament_id": string,
"id": string,
"initial_g": number,
"note": string,
"opened_at": string | null,
"purchase_cost_cents": number,
"purchased_at": string,
"remaining_g": number,
"status": Database["public"]['Enums']["spool_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "spools"
        isOneToOne: true
        isSetofReturn: false
      } },
"create_manual_order":
{ Args: { "p_channel": Database["public"]['Enums']["sales_channel"],"p_contact": Json,"p_items": Json,"p_notes"?: string,"p_shipping_address"?: Json,"p_shipping_cents"?: number,"p_shipping_method"?: Database["public"]['Enums']["shipping_method"] }; Returns: {
              "channel": Database["public"]['Enums']["sales_channel"],
"contact_name": string,
"created_at": string,
"created_by": string | null,
"discount_cents": number,
"expires_at": string | null,
"guest_email": string | null,
"guest_phone": string | null,
"id": string,
"internal_notes": string,
"needs_review": boolean,
"notes": string,
"number": string,
"paid_at": string | null,
"payment_method": string,
"profile_id": string | null,
"public_token": string,
"review_reason": string | null,
"shipping_address": Json | null,
"shipping_cents": number,
"shipping_method": Database["public"]['Enums']["shipping_method"],
"shipping_zone": string | null,
"status": Database["public"]['Enums']["order_status"],
"subtotal_cents": number,
"total_cents": number,
"tracking_code": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"custom_access_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"customer_colors":
{ Args: { "p_qty"?: number,"p_variant_id"?: string }; Returns: {
              "color_hex": string,"color_name": string,"filament_id": string,"material": Database["public"]['Enums']["filament_material"]
            }[]
                           },
"estimate_unit_cost":
{ Args: { "p_variant_id": string }; Returns: number
                           },
"expire_pending_orders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fail_job":
{ Args: { "job_error": string,"job_id": string,"retryable"?: boolean,"worker_id": string }; Returns: Database["public"]['Enums']["job_status"]
                           },
"finish_print_job":
{ Args: { "p_consumption"?: Json,"p_failure_reason"?: string,"p_job_id": string,"p_status": Database["public"]['Enums']["print_job_status"] }; Returns: {
              "colors": NonNullable<Json>,
"created_at": string,
"created_by": string | null,
"estimated_seconds": number | null,
"failure_reason": string | null,
"finished_at": string | null,
"grams_used": number,
"id": string,
"model_version_id": string | null,
"notes": string,
"order_id": string | null,
"order_item_id": string | null,
"priority": number,
"qty": number,
"slice_result_id": string | null,
"spools_used": NonNullable<Json>,
"started_at": string | null,
"status": Database["public"]['Enums']["print_job_status"],
"stock_item_id": string | null,
"title": string,
"updated_at": string,
"variant_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "print_jobs"
        isOneToOne: true
        isSetofReturn: false
      } },
"force_sign_out":
{ Args: { "target": string }; Returns: number
                           },
"has_role":
{ Args: { "roles": (Database["public"]['Enums']["user_role"])[] }; Returns: boolean
                           },
"heartbeat_job":
{ Args: { "job_id": string,"job_message"?: string,"job_progress"?: number,"worker_id": string }; Returns: boolean
                           },
"inventory_actor_ok":
{ Args: { "roles"?: (Database["public"]['Enums']["user_role"])[] }; Returns: boolean
                           },
"is_product_public":
{ Args: { "target": string }; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"order_on_paid":
{ Args: { "p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: undefined
                           },
"order_release":
{ Args: { "p_order": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']>,"p_reason": string }; Returns: undefined
                           },
"order_status_label":
{ Args: { "p": Database["public"]['Enums']["order_status"] }; Returns: string
                           },
"order_tracking":
{ Args: { "p_number": string,"p_token": string }; Returns: Json
                           },
"order_transition_allowed":
{ Args: { "p_from": Database["public"]['Enums']["order_status"],"p_to": Database["public"]['Enums']["order_status"] }; Returns: boolean
                           },
"params_key":
{ Args: { "params": Json }; Returns: string
                           },
"place_order":
{ Args: { "p_cart_id": string,"p_contact": Json,"p_expires_at"?: string,"p_notes"?: string,"p_payment_method": string,"p_profile_id": string,"p_shipping_address": Json,"p_shipping_cents": number,"p_shipping_method": Database["public"]['Enums']["shipping_method"],"p_shipping_zone": string }; Returns: {
              "channel": Database["public"]['Enums']["sales_channel"],
"contact_name": string,
"created_at": string,
"created_by": string | null,
"discount_cents": number,
"expires_at": string | null,
"guest_email": string | null,
"guest_phone": string | null,
"id": string,
"internal_notes": string,
"needs_review": boolean,
"notes": string,
"number": string,
"paid_at": string | null,
"payment_method": string,
"profile_id": string | null,
"public_token": string,
"review_reason": string | null,
"shipping_address": Json | null,
"shipping_cents": number,
"shipping_method": Database["public"]['Enums']["shipping_method"],
"shipping_zone": string | null,
"status": Database["public"]['Enums']["order_status"],
"subtotal_cents": number,
"total_cents": number,
"tracking_code": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_publish_block":
{ Args: { "target": string }; Returns: string
                           },
"queue_backlog_days":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"rate_limit_take":
{ Args: { "p_capacity": number,"p_cost"?: number,"p_key": string,"p_refill_seconds": number }; Returns: boolean
                           },
"record_manual_payment":
{ Args: { "p_amount_cents": number,"p_note"?: string,"p_order_id": string,"p_proof_path"?: string,"p_provider": Database["public"]['Enums']["payment_provider"] }; Returns: {
              "channel": Database["public"]['Enums']["sales_channel"],
"contact_name": string,
"created_at": string,
"created_by": string | null,
"discount_cents": number,
"expires_at": string | null,
"guest_email": string | null,
"guest_phone": string | null,
"id": string,
"internal_notes": string,
"needs_review": boolean,
"notes": string,
"number": string,
"paid_at": string | null,
"payment_method": string,
"profile_id": string | null,
"public_token": string,
"review_reason": string | null,
"shipping_address": Json | null,
"shipping_cents": number,
"shipping_method": Database["public"]['Enums']["shipping_method"],
"shipping_zone": string | null,
"status": Database["public"]['Enums']["order_status"],
"subtotal_cents": number,
"total_cents": number,
"tracking_code": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"record_provider_payment":
{ Args: { "p_amount_cents": number,"p_expires_at"?: string,"p_method": string,"p_order_id": string,"p_provider_order_id": string,"p_provider_payment_id": string,"p_raw"?: Json,"p_reference"?: string,"p_status": Database["public"]['Enums']["payment_status"],"p_status_detail": string,"p_ticket_url"?: string }; Returns: Json
                           },
"register_spool":
{ Args: { "p_cost_cents": number,"p_filament_id": string,"p_initial_g": number,"p_note"?: string,"p_purchased_at"?: string }; Returns: {
              "ams_slot": number | null,
"created_at": string,
"emptied_at": string | null,
"filament_id": string,
"id": string,
"initial_g": number,
"note": string,
"opened_at": string | null,
"purchase_cost_cents": number,
"purchased_at": string,
"remaining_g": number,
"status": Database["public"]['Enums']["spool_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "spools"
        isOneToOne: true
        isSetofReturn: false
      } },
"release_stock":
{ Args: { "p_note"?: string,"p_order_id"?: string,"p_qty": number,"p_stock_item_id": string }; Returns: {
              "created_at": string,
"id": string,
"label": string,
"location": string,
"min_qty": number,
"params": NonNullable<Json>,
"params_hash": string | null,
"qty_on_hand": number,
"qty_reserved": number,
"updated_at": string,
"variant_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "stock_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"reserve_stock":
{ Args: { "p_note"?: string,"p_order_id"?: string,"p_qty": number,"p_stock_item_id": string }; Returns: {
              "created_at": string,
"id": string,
"label": string,
"location": string,
"min_qty": number,
"params": NonNullable<Json>,
"params_hash": string | null,
"qty_on_hand": number,
"qty_reserved": number,
"updated_at": string,
"variant_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "stock_items"
        isOneToOne: true
        isSetofReturn: false
      } },
"sales_lines":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "channel": Database["public"]['Enums']["sales_channel"],"line_total_cents": number,"number": string,"order_discount_cents": number,"order_id": string,"order_shipping_cents": number,"order_subtotal_cents": number,"order_total_cents": number,"paid_at": string,"payment_method": string,"product_name": string,"qty": number,"sku": string,"status": Database["public"]['Enums']["order_status"],"unit_cost_cents": number,"unit_price_cents": number,"variant_name": string
            }[]
                           },
"set_spool_state":
{ Args: { "p_ams_slot"?: number,"p_spool_id": string,"p_status": Database["public"]['Enums']["spool_status"] }; Returns: {
              "ams_slot": number | null,
"created_at": string,
"emptied_at": string | null,
"filament_id": string,
"id": string,
"initial_g": number,
"note": string,
"opened_at": string | null,
"purchase_cost_cents": number,
"purchased_at": string,
"remaining_g": number,
"status": Database["public"]['Enums']["spool_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "spools"
        isOneToOne: true
        isSetofReturn: false
      } },
"set_spool_weight":
{ Args: { "p_note"?: string,"p_remaining_g": number,"p_spool_id": string }; Returns: {
              "ams_slot": number | null,
"created_at": string,
"emptied_at": string | null,
"filament_id": string,
"id": string,
"initial_g": number,
"note": string,
"opened_at": string | null,
"purchase_cost_cents": number,
"purchased_at": string,
"remaining_g": number,
"status": Database["public"]['Enums']["spool_status"],
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "spools"
        isOneToOne: true
        isSetofReturn: false
      } },
"start_print_job":
{ Args: { "p_job_id": string }; Returns: {
              "colors": NonNullable<Json>,
"created_at": string,
"created_by": string | null,
"estimated_seconds": number | null,
"failure_reason": string | null,
"finished_at": string | null,
"grams_used": number,
"id": string,
"model_version_id": string | null,
"notes": string,
"order_id": string | null,
"order_item_id": string | null,
"priority": number,
"qty": number,
"slice_result_id": string | null,
"spools_used": NonNullable<Json>,
"started_at": string | null,
"status": Database["public"]['Enums']["print_job_status"],
"stock_item_id": string | null,
"title": string,
"updated_at": string,
"variant_id": string | null
            }
                          SetofOptions: {
        from: "*"
        to: "print_jobs"
        isOneToOne: true
        isSetofReturn: false
      } },
"store_variant_stock":
{ Args: { "p_variant_ids"?: (string)[] }; Returns: {
              "available": number,"variant_id": string
            }[]
                           },
"transition_order":
{ Args: { "p_actor"?: string,"p_note"?: string,"p_order_id": string,"p_to": Database["public"]['Enums']["order_status"] }; Returns: {
              "channel": Database["public"]['Enums']["sales_channel"],
"contact_name": string,
"created_at": string,
"created_by": string | null,
"discount_cents": number,
"expires_at": string | null,
"guest_email": string | null,
"guest_phone": string | null,
"id": string,
"internal_notes": string,
"needs_review": boolean,
"notes": string,
"number": string,
"paid_at": string | null,
"payment_method": string,
"profile_id": string | null,
"public_token": string,
"review_reason": string | null,
"shipping_address": Json | null,
"shipping_cents": number,
"shipping_method": Database["public"]['Enums']["shipping_method"],
"shipping_zone": string | null,
"status": Database["public"]['Enums']["order_status"],
"subtotal_cents": number,
"total_cents": number,
"tracking_code": string | null,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "orders"
        isOneToOne: true
        isSetofReturn: false
      } },
"user_activity":
{ Args: { "target": string }; Returns: Json
                           }
          }
          Enums: {
            "filament_material": "PLA"|"PETG"|"TPU"|"ABS"|"ASA","fulfillment_kind": "stock"|"made_to_order"|"both","image_kind": "photo"|"render"|"timelapse","item_fulfillment": "from_stock"|"print","job_status": "queued"|"running"|"done"|"failed"|"canceled","job_type": "analyze_mesh"|"generate_parametric"|"apply_edit"|"slice"|"render"|"image_to_3d"|"order_finalize","model_license": "own"|"cc0"|"cc_by"|"commercial_purchased"|"nc"|"unknown","model_source": "parametric"|"mesh_3mf"|"mesh_stl"|"step"|"ai_generated","movement_kind": "print_consume"|"purchase"|"adjust"|"sale"|"return"|"failed_print"|"reserve"|"release"|"production","order_status": "pending_payment"|"paid"|"in_queue"|"printing"|"post_processing"|"ready"|"shipped"|"delivered"|"picked_up"|"cancelled"|"refunded"|"expired","payment_provider": "mercadopago"|"cash"|"transfer_manual","payment_status": "pending"|"in_process"|"approved"|"rejected"|"cancelled"|"expired"|"refunded","print_job_status": "queued"|"printing"|"done"|"failed"|"cancelled","product_status": "draft"|"active"|"archived","sales_channel": "web"|"whatsapp"|"marketplace"|"mercadolibre"|"presencial","shipping_method": "pickup"|"local_delivery"|"parcel","spool_status": "sealed"|"open"|"empty","user_role": "owner"|"admin"|"lab"|"ventas"|"cliente"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "filament_material": ["PLA", "PETG", "TPU", "ABS", "ASA"],"fulfillment_kind": ["stock", "made_to_order", "both"],"image_kind": ["photo", "render", "timelapse"],"item_fulfillment": ["from_stock", "print"],"job_status": ["queued", "running", "done", "failed", "canceled"],"job_type": ["analyze_mesh", "generate_parametric", "apply_edit", "slice", "render", "image_to_3d", "order_finalize"],"model_license": ["own", "cc0", "cc_by", "commercial_purchased", "nc", "unknown"],"model_source": ["parametric", "mesh_3mf", "mesh_stl", "step", "ai_generated"],"movement_kind": ["print_consume", "purchase", "adjust", "sale", "return", "failed_print", "reserve", "release", "production"],"order_status": ["pending_payment", "paid", "in_queue", "printing", "post_processing", "ready", "shipped", "delivered", "picked_up", "cancelled", "refunded", "expired"],"payment_provider": ["mercadopago", "cash", "transfer_manual"],"payment_status": ["pending", "in_process", "approved", "rejected", "cancelled", "expired", "refunded"],"print_job_status": ["queued", "printing", "done", "failed", "cancelled"],"product_status": ["draft", "active", "archived"],"sales_channel": ["web", "whatsapp", "marketplace", "mercadolibre", "presencial"],"shipping_method": ["pickup", "local_delivery", "parcel"],"spool_status": ["sealed", "open", "empty"],"user_role": ["owner", "admin", "lab", "ventas", "cliente"]
          }
        }
} as const
