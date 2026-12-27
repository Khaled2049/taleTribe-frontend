# Functions run as their own account with only what they use, not the
# default compute account (which holds project Editor).
resource "google_service_account" "functions" {
  account_id   = "novelsync-functions"
  display_name = "Firebase Functions runtime"
  project      = var.project_id
}

locals {
  functions_service_account = google_service_account.functions.email
  # Firestore, Auth admin (claims, magic links, revocation checks), logs, and
  # receiving the onInviteApproved Firestore event.
  functions_project_roles = toset([
    "roles/datastore.user",
    "roles/firebaseauth.admin",
    "roles/logging.logWriter",
    "roles/eventarc.eventReceiver",
  ])
}

resource "google_project_iam_member" "functions" {
  for_each = local.functions_project_roles
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${local.functions_service_account}"
}

resource "google_secret_manager_secret_iam_member" "secret_access" {
  for_each  = google_secret_manager_secret.secrets
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${local.functions_service_account}"
}

# Eventarc delivers Firestore events as this account: Pub/Sub mints its push
# token, and the account must be allowed to invoke the trigger function.
resource "google_service_account_iam_member" "functions_pubsub_tokens" {
  service_account_id = google_service_account.functions.name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
}

data "google_cloud_run_v2_service" "on_invite_approved" {
  name     = "oninviteapproved"
  location = var.region
  project  = var.project_id
}

resource "google_cloud_run_v2_service_iam_member" "functions_event_invoker" {
  name     = data.google_cloud_run_v2_service.on_invite_approved.name
  location = data.google_cloud_run_v2_service.on_invite_approved.location
  role     = "roles/run.invoker"
  member   = "serviceAccount:${local.functions_service_account}"
}

# CI deploys Functions that run as this account.
resource "google_service_account_iam_member" "github_deploys_functions" {
  service_account_id = google_service_account.functions.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${data.google_service_account.github_actions.email}"
}

# Gen 2 Functions build with the default compute account. This is what it
# keeps once Editor is removed from it.
resource "google_project_iam_member" "functions_builder" {
  project = var.project_id
  role    = "roles/cloudbuild.builds.builder"
  member  = "serviceAccount:${data.google_project.current.number}-compute@developer.gserviceaccount.com"
}

# agents, recs and creditProxy each grant run.invoker to the Functions account
# in their own Terraform (variable firebase_functions_service_account).

# Deployment permissions are provisioned separately from application resources.
data "google_service_account" "github_actions" {
  account_id = "deploy-frontend"
  project    = var.project_id
}
