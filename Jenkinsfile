
pipeline {
    agent any

    options {
        timestamps()
    }

    stages {
        stage('Backend CI') {
            steps {
                dir('backend') {
                    bat 'npm install'
                    bat 'node --check src/server.js'
                }
            }
        }

        stage('Frontend CI') {
            steps {
                dir('frontend') {
                    bat 'npm install'
                    bat 'npm run build'
                }
            }
        }

        stage('Branch Validation') {
            steps {
                script {
                    if (env.BRANCH_NAME == 'develop') {
                        echo 'Develop branch: CI only'
                    } else if (env.BRANCH_NAME == 'main') {
                        echo 'Main branch: CI passed. Ready for release workflow.'
                    } else {
                        echo "Branch: ${env.BRANCH_NAME}"
                    }
                }
            }
        }
    }

    post {
        success {
            echo 'OpsRelay CI completed successfully.'
        }
        failure {
            echo 'OpsRelay CI failed. Check the build logs.'
        }
    }
}
