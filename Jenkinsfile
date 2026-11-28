
pipeline {
    agent any

    options {
        timestamps()
    }

    stages {
        stage('Backend CI') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                    sh 'node --check src/server.js'
                }
            }
        }

        stage('Backend Security Scan'){
          steps{
            dir('backend'){
              sh 'npm audit --audit-level=high'
            }
          }
        }

        stage('Frontend CI') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm run build'
                }
            }
        }

        stage('Frontend Security Scan') {
              steps {
                  dir('frontend') {
                      sh 'npm audit --audit-level=high'
                  }
              }
        }  

        stage('Secret Scan- Gitleaks'){
          steps{
            sh '''
              docker run --rm \
              -v "$WORKSPACE:/path" \
              -w /path \
              ghcr.io/gitleaks/gitleaks:v8.24.3 \
              git --redact --exit-code 1 .
            '''
          }
        }


        stage('Trivy Filesystem Scan') {
            steps {
                sh '''
                    docker run --rm \
                      -v "$WORKSPACE:/work" \
                      aquasec/trivy:latest \
                      fs \
                      --scanners vuln,misconfig \
                      --severity HIGH,CRITICAL \
                      --ignore-unfixed \
                      --exit-code 1 \
                      /work
                '''
            }
        }
      
        stage('Docker Image Build') {
            steps {
                sh '''
                    docker build -t opsrelay-backend:${BUILD_NUMBER} ./backend
                    docker build -t opsrelay-frontend:${BUILD_NUMBER} ./frontend
                '''
            }
        }
  
        stage('Trivy Docker Image Scan') {
            steps {
                sh '''
                    docker run --rm \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      aquasec/trivy:latest \
                      image \
                      --severity HIGH,CRITICAL \
                      --ignore-unfixed \
                      --exit-code 1 \
                      opsrelay-backend:${BUILD_NUMBER}

                    docker run --rm \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      aquasec/trivy:latest \
                      image \
                      --severity HIGH,CRITICAL \
                      --ignore-unfixed \
                      --exit-code 1 \
                      opsrelay-frontend:${BUILD_NUMBER}
                '''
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
