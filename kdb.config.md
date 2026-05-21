# KDB config
Edit this file to update KDB's settings. No technical knowledge needed —
just replace the placeholder values with your own URLs and names.

## Notion URLs
comms_guidelines: YOUR_NOTION_COMMS_GUIDELINES_URL
slack_update_template: YOUR_NOTION_SLACK_UPDATE_TEMPLATE_URL
product_specs_database: YOUR_NOTION_PRODUCT_SPECS_DATABASE_URL
launch_tracker: YOUR_NOTION_LAUNCH_TRACKER_URL
roadmap: YOUR_NOTION_ROADMAP_URL
meetings_db: YOUR_NOTION_MEETINGS_DATABASE_URL

## Slack channels
product_updates: #YOUR_PRODUCT_UPDATE_CHANNEL
daily_standup: #YOUR_STANDUP_CHANNEL
announcements: #YOUR_ANNOUNCEMENTS_CHANNEL
weekly_brief: #YOUR_BRIEF_POSTING_CHANNEL

## Amplitude dashboards
north_star: YOUR_AMPLITUDE_DASHBOARD_URL
growth: YOUR_AMPLITUDE_DASHBOARD_URL

## Looker dashboards
# Add your key dashboard IDs here. KDB queries these directly.
# Format: name: https://yourinstance.looker.com/dashboards/NNN
main: YOUR_LOOKER_DASHBOARD_URL

## Weekly brief
channel: #YOUR_BRIEF_POSTING_CHANNEL
schedule: 9am Monday

dashboards:
  - name: YOUR_DASHBOARD_NAME
    source: Looker
    id: YOUR_DASHBOARD_ID
    metrics: YOUR_METRIC_1, YOUR_METRIC_2
  - name: YOUR_DASHBOARD_NAME
    source: Amplitude
    id: YOUR_AMPLITUDE_DASHBOARD_ID
    metrics: YOUR_METRIC_1, YOUR_METRIC_2

wow_metrics: YOUR_METRIC_1, YOUR_METRIC_2, YOUR_METRIC_3

## Competitor analysis
# Run /competitor-pricing (broad) or /competitor-pricing-deep-dive (category focus).
# Both commands run a guided setup if these values are still placeholders.
#
# Scripts: scripts/competitor-pricing/
# Output:  reports/competitor/runs/YYYY-MM-DD/ and reports/competitor/

industry: YOUR_INDUSTRY
# e.g. "online healthcare", "B2B SaaS", "consumer insurance", "retail banking"

categories:
  - YOUR_PRIMARY_CATEGORY     # e.g. "subscription-plan", "weight-loss", "annual-policy"
  - YOUR_SECONDARY_CATEGORY

deep_dive_category: YOUR_PRIMARY_CATEGORY
# Used by /competitor-pricing-deep-dive when no category argument is passed

pricing_unit: YOUR_PRICING_UNIT
# e.g. "per month", "per dose", "per policy", "per seat"

product_variants:
  - YOUR_VARIANT_1    # e.g. "Starter plan", "50mg dose", "Basic cover"
  - YOUR_VARIANT_2

key_attributes:
  - YOUR_ATTRIBUTE_1    # e.g. "monthly price", "what's included", "minimum commitment"
  - YOUR_ATTRIBUTE_2    # e.g. "support model", "free trial", "money-back guarantee"

## People
# Stakeholder intelligence — used by /stakeholder-scan and /prep.
# Slack IDs: from Slack profile > copy member ID (format: U0123456789).
# Notion IDs: from Notion profile URL.

peers:
  - name: "TEAM_MEMBER_NAME"
    slack_id: YOUR_SLACK_ID
    notion_id: YOUR_NOTION_ID
    role: "YOUR_ROLE"
    group: team
  - name: "TEAM_MEMBER_NAME"
    slack_id: YOUR_SLACK_ID
    role: "YOUR_ROLE"
    group: team

leadership:
  - name: "LEADER_NAME"
    slack_id: YOUR_SLACK_ID
    notion_id: YOUR_NOTION_ID
    role: "YOUR_ROLE"
    group: leadership
    slug: your-slug

cross_team:
  - name: "CROSS_TEAM_NAME"
    slack_id: YOUR_SLACK_ID
    role: "YOUR_ROLE"
    group: cross-team
    slug: your-slug

monitored_channels_for_people:
  - "#YOUR_MAIN_TEAM_CHANNEL"
  - "#YOUR_PRODUCT_CHANNEL"
  - "#YOUR_ANNOUNCEMENTS_CHANNEL"

monitored_notion_pages_for_people:
  - YOUR_NOTION_MEETINGS_DATABASE_URL

## Jira
default_project_key: YOUR_PROJECT_KEY
jira_board: YOUR_JIRA_BOARD_URL

# Used by /error-triage and /langsmith-feedback-review.
jira_project: YOUR_JIRA_PROJECT_KEY
jira_epic_key: YOUR_ERROR_TRIAGE_EPIC_KEY
jira_feedback_epic_key: YOUR_FEEDBACK_REVIEW_EPIC_KEY
jira_default_assignee: YOUR_DEFAULT_ASSIGNEE_NAME

## You
# Used by /sweep-slack, /sweep-meetings, and meeting-notes Todos rule.
your_name: YOUR_NAME
your_initials: YOUR_INITIALS
your_slack_user_id: YOUR_SLACK_USER_ID

# Comma-separated. /sweep-slack escalates urgency when commitment is made to anyone here.
leadership_names: NAME_1, NAME_2, NAME_3

## LangSmith
# Used by /error-triage and /langsmith-feedback-review.
langsmith_project: YOUR_LANGSMITH_PROJECT_NAME
langsmith_api_url: https://eu.api.smith.langchain.com
evaluation_framework_path: scripts/langsmith-feedback-review/framework.md
todos_data_source: YOUR_NOTION_TODOS_DATA_SOURCE_URL
work_hub: YOUR_NOTION_WORK_HUB_URL
